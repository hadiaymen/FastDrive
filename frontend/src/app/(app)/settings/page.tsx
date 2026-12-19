
"use client";
import { useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BookOpen, Pencil, Plus } from "lucide-react";
import { auditService, authService, userService } from "@/services";
import { userSchema, type UserValues } from "@/schemas";
import { useAuthStore } from "@/stores/auth";
import { cleanPayload, formatDateTime, getApiError, labelize } from "@/utils/format";
import type { User } from "@/types";
import { toast } from "@/stores/toast";
import { Button, Card, DetailRow, EmptyState, ErrorState, Input, PageHeader, Select, Skeleton, TableSkeleton } from "@/components/ui/primitives";
import { DataTable } from "@/components/tables/data-table";
import { Dialog } from "@/components/dialogs/dialog";
import { CheckboxField, FormError, FormField } from "@/components/forms/fields";
import { SchedulingSettingsCard } from "@/features/scheduling/scheduling-settings";
import { isAdminRole } from "@/stores/auth";

function UserForm({ initial, onDone, onCancel }: { initial?: User; onDone: () => void; onCancel: () => void }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<UserValues>({
    resolver: zodResolver(userSchema),
    defaultValues: initial ? {
      full_name: initial.full_name, email: initial.email, password: "", role: initial.role,
      is_active: initial.is_active, learner_id: initial.learner_id ?? "",
    } : { role: "office_staff", is_active: true, full_name: "", email: "", password: "", learner_id: "" },
  });
  const onSubmit = async (values: UserValues) => {
    setServerError(null);
    if (!initial && (!values.password || values.password.length < 8)) {
      setServerError("Set a password of at least 8 characters for the new user."); return;
    }
    try {
      const payload = cleanPayload({ ...values });
      if (initial) await userService.update(initial.id, payload);
      else await userService.create(payload);
      onDone();
    } catch (error) { setServerError(getApiError(error).detail); }
  };
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {serverError ? <FormError message={serverError} /> : null}
      <FormField label="Full name" htmlFor="user_full_name" required error={errors.full_name?.message}><Input id="user_full_name" {...register("full_name")} /></FormField>
      <FormField label="Email" htmlFor="user_email" required error={errors.email?.message}><Input id="user_email" type="email" {...register("email")} /></FormField>
      <FormField label={initial ? "New password (leave blank to keep)" : "Password"} htmlFor="user_password" required={!initial} error={errors.password?.message}>
        <Input id="user_password" type="password" autoComplete="new-password" {...register("password")} /></FormField>
      <FormField label="Role" htmlFor="user_role" required error={errors.role?.message}>
        <Select id="user_role" {...register("role")}>
          <option value="owner">Owner</option><option value="office_staff">Office Staff</option>
          <option value="instructor">Instructor</option><option value="learner">Learner</option><option value="guardian">Guardian</option>
        </Select></FormField>
      <FormField label="Linked learner ID (learner role only)" htmlFor="user_learner_id" error={errors.learner_id?.message}
        hint="Paste the learner profile UUID for learner accounts.">
        <Input id="user_learner_id" {...register("learner_id")} /></FormField>
      <CheckboxField label="Account is active" htmlFor="user_is_active" {...register("is_active")} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={isSubmitting}>{initial ? "Save user" : "Create user"}</Button>
      </div>
    </form>
  );
}

export default function SettingsPage() {
  const user = useAuthStore((s) => s.user);
  const setUser = useAuthStore((s) => s.setUser);
  const isOwner = user?.role === "owner";
  const queryClient = useQueryClient();
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);

  const meQuery = useQuery({ queryKey: ["auth-me"], queryFn: () => authService.me() });
  const profile = meQuery.data ?? user;
  const usersQuery = useQuery({
    queryKey: ["users"], enabled: isOwner,
    queryFn: async () => { const data = await userService.list(); return Array.isArray(data) ? data : data.items; },
  });
  const auditQuery = useQuery({
    queryKey: ["audit-logs"], enabled: isOwner,
    queryFn: () => auditService.list({ page: 1, page_size: 20 }),
  });
  const refreshProfile = useMutation({
    mutationFn: () => authService.me(),
    onSuccess: (me) => { setUser(me); toast.success("Profile refreshed."); },
    onError: (e) => toast.error(getApiError(e).detail),
  });
  const invalidateUsers = () => queryClient.invalidateQueries({ queryKey: ["users"] });

  return (
    <div>
      <PageHeader title="Settings" subtitle="Your profile and school administration" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="h-fit p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-semibold text-slate-900">Current user</h2>
            <Button variant="secondary" loading={refreshProfile.isPending} onClick={() => refreshProfile.mutate()}>Refresh profile</Button>
          </div>
          {meQuery.isLoading && !profile ? <Skeleton className="h-32 w-full" /> : profile ? (
            <dl className="divide-y divide-slate-100">
              <DetailRow label="Name" value={profile.full_name} />
              <DetailRow label="Email" value={profile.email} />
              <DetailRow label="Role" value={labelize(profile.role)} />
              <DetailRow label="Status" value={profile.is_active ? "Active" : "Inactive"} />
              {profile.learner_id ? <DetailRow label="Learner profile" value={<Link href={`/learners/${profile.learner_id}`} className="font-medium text-amber-700 hover:underline">View my profile</Link>} /> : null}
            </dl>
          ) : <ErrorState message={getApiError(meQuery.error).detail} onRetry={() => meQuery.refetch()} />}
        </Card>
        <Card className="h-fit p-5">
          <h2 className="mb-3 font-semibold text-slate-900">Course settings</h2>
          <p className="text-sm text-slate-600">
            {isOwner ? "Course prices, minimum ages and availability are edited from the Courses page."
              : "Course prices and settings are managed by the school owner."}
          </p>
          <Link href="/courses"><Button variant="secondary" className="mt-4"><BookOpen className="h-4 w-4" /> {isOwner ? "Edit courses" : "View courses"}</Button></Link>
        </Card>
      </div>
      {isAdminRole(user?.role) ? <SchedulingSettingsCard isOwner={isOwner} /> : null}
      {isOwner ? (
        <>
          <Card className="mt-6">
            <div className="flex items-center justify-between px-4 py-3">
              <h2 className="font-semibold text-slate-900">User management</h2>
              <Button onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" /> Add user</Button>
            </div>
            {usersQuery.isLoading ? <TableSkeleton />
              : usersQuery.isError ? <ErrorState message={getApiError(usersQuery.error).detail} onRetry={() => usersQuery.refetch()} />
              : !usersQuery.data || usersQuery.data.length === 0 ? <EmptyState title="No users found" />
              : <DataTable<User> rows={usersQuery.data} columns={[
                  { key: "name", header: "User", render: (u) => <span className="font-medium text-slate-900">{u.full_name}<span className="block text-xs font-normal text-slate-400">{u.email}</span></span> },
                  { key: "role", header: "Role", render: (u) => labelize(u.role) },
                  { key: "active", header: "Active", render: (u) => u.is_active ? "Yes" : "No" },
                  { key: "actions", header: "Actions", render: (u) => <Button variant="ghost" className="px-2 py-1" onClick={() => setEditing(u)} aria-label={`Edit user ${u.full_name}`}><Pencil className="h-4 w-4" /> Edit</Button> },
                ]} />}
          </Card>
          <Card className="mt-6 p-5">
            <h2 className="mb-3 font-semibold text-slate-900">Recent audit activity</h2>
            {auditQuery.isLoading ? <Skeleton className="h-32 w-full" />
              : auditQuery.isError ? <ErrorState message={getApiError(auditQuery.error).detail} onRetry={() => auditQuery.refetch()} />
              : !auditQuery.data || auditQuery.data.items.length === 0 ? <EmptyState title="No audit entries yet" />
              : <ul className="space-y-3">{auditQuery.data.items.map((entry) => (
                  <li key={entry.id} className="border-b border-slate-100 pb-2 text-sm last:border-0">
                    <span className="text-slate-800">{entry.summary}</span>
                    <span className="block text-xs text-slate-400">{labelize(entry.entity_type)} · {formatDateTime(entry.created_at)}</span>
                  </li>))}</ul>}
          </Card>
        </>
      ) : null}
      <Dialog open={addOpen} title="Add user" onClose={() => setAddOpen(false)}>
        <UserForm onCancel={() => setAddOpen(false)} onDone={() => { setAddOpen(false); toast.success("User created."); invalidateUsers(); }} />
      </Dialog>
      <Dialog open={Boolean(editing)} title={editing ? `Edit ${editing.full_name}` : "Edit user"} onClose={() => setEditing(null)}>
        {editing ? <UserForm initial={editing} onCancel={() => setEditing(null)}
          onDone={() => { setEditing(null); toast.success("User updated."); invalidateUsers(); }} /> : null}
      </Dialog>
    </div>
  );
}
