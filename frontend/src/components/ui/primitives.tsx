
"use client";
import React from "react";
import { AlertTriangle, Inbox, Loader2, RefreshCw } from "lucide-react";
import { labelize } from "@/utils/format";

export function cn(...parts: Array<string | false | null | undefined>): string { return parts.filter(Boolean).join(" "); }

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; loading?: boolean };
export function Button({ variant = "primary", loading, children, className, disabled, ...rest }: ButtonProps) {
  const styles = {
    primary: "bg-amber-500 text-slate-900 hover:bg-amber-400 font-semibold",
    secondary: "bg-white text-slate-700 border border-slate-300 hover:bg-slate-50",
    danger: "bg-red-600 text-white hover:bg-red-500",
    ghost: "text-slate-600 hover:bg-slate-100",
  }[variant];
  return (
    <button {...rest} disabled={disabled || loading}
      className={cn("inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm transition focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50", styles, className)}>
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}{children}
    </button>
  );
}
// min-w-0: a card in a CSS grid must shrink below a wide table's
// min-content, otherwise the whole page overflows horizontally on mobile
// (the table then scrolls inside DataTable's overflow-x-auto wrapper).
export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("min-w-0 rounded-xl border border-slate-200 bg-white shadow-sm", className)}>{children}</div>;
}
export const inputClass = "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200 disabled:bg-slate-50";
export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) { return <input ref={ref} className={cn(inputClass, className)} {...rest} />; });
export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...rest }, ref) { return <select ref={ref} className={cn(inputClass, className)} {...rest}>{children}</select>; });
export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, ...rest }, ref) { return <textarea ref={ref} className={cn(inputClass, className)} {...rest} />; });

const STATUS_COLORS: Record<string, string> = {
  new: "bg-sky-100 text-sky-800", contacted: "bg-indigo-100 text-indigo-800",
  trial_requested: "bg-violet-100 text-violet-800", trial_scheduled: "bg-purple-100 text-purple-800",
  trial_completed: "bg-teal-100 text-teal-800", converted: "bg-emerald-100 text-emerald-800",
  not_interested: "bg-slate-200 text-slate-600",
  registered: "bg-sky-100 text-sky-800", awaiting_documents: "bg-amber-100 text-amber-800",
  enrollment_pending: "bg-orange-100 text-orange-800", active: "bg-emerald-100 text-emerald-800",
  on_hold: "bg-yellow-100 text-yellow-800", completed: "bg-teal-100 text-teal-800", cancelled: "bg-red-100 text-red-700",
  requested: "bg-violet-100 text-violet-800", scheduled: "bg-purple-100 text-purple-800", no_show: "bg-red-100 text-red-700",
  draft: "bg-slate-200 text-slate-700", pending_documents: "bg-amber-100 text-amber-800",
  pending_signature: "bg-orange-100 text-orange-800", confirmed: "bg-emerald-100 text-emerald-800",
  unpaid: "bg-red-100 text-red-700", partially_paid: "bg-amber-100 text-amber-800", paid: "bg-emerald-100 text-emerald-800",
  not_uploaded: "bg-slate-200 text-slate-600", uploaded: "bg-sky-100 text-sky-800",
  under_review: "bg-amber-100 text-amber-800", verified: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red-100 text-red-700", reupload_required: "bg-orange-100 text-orange-800",
  rescheduled: "bg-amber-100 text-amber-800", available: "bg-emerald-100 text-emerald-800",
  booked: "bg-purple-100 text-purple-800", under_maintenance: "bg-orange-100 text-orange-800",
  out_of_service: "bg-red-100 text-red-700", inactive: "bg-slate-200 text-slate-600",
  pending: "bg-amber-100 text-amber-800", sent: "bg-emerald-100 text-emerald-800",
  failed: "bg-red-100 text-red-700", mock_not_sent: "bg-slate-200 text-slate-700",
  read: "bg-sky-100 text-sky-800", approved: "bg-emerald-100 text-emerald-800",
  included: "bg-teal-100 text-teal-800", extra: "bg-indigo-100 text-indigo-800",
  submitted: "bg-emerald-100 text-emerald-800", corrected: "bg-violet-100 text-violet-800",
  excellent: "bg-emerald-100 text-emerald-800", good: "bg-teal-100 text-teal-800",
  satisfactory: "bg-sky-100 text-sky-800", needs_improvement: "bg-amber-100 text-amber-800",
  unsatisfactory: "bg-red-100 text-red-700", reviewed: "bg-sky-100 text-sky-800",
  low: "bg-slate-100 text-slate-700", medium: "bg-amber-100 text-amber-800", high: "bg-red-100 text-red-700",
  beginner: "bg-sky-100 text-sky-800", intermediate: "bg-amber-100 text-amber-800", advanced: "bg-violet-100 text-violet-800",
  in_progress: "bg-amber-100 text-amber-800", expired: "bg-red-100 text-red-700",
  passed: "bg-emerald-100 text-emerald-800",
  not_evaluated: "bg-slate-200 text-slate-600", training_in_progress: "bg-sky-100 text-sky-800",
  needs_more_practice: "bg-amber-100 text-amber-800", almost_ready: "bg-teal-100 text-teal-800",
  recommended_for_test: "bg-emerald-100 text-emerald-800", revoked: "bg-red-100 text-red-700",
  continue_planned: "bg-sky-100 text-sky-800", repeat_skill: "bg-amber-100 text-amber-800",
  practise_specific: "bg-amber-100 text-amber-800", additional_practice: "bg-orange-100 text-orange-800",
  review_theory: "bg-indigo-100 text-indigo-800", consider_readiness: "bg-emerald-100 text-emerald-800",
};
export function StatusPill({ status }: { status: string }) {
  return <span className={cn("inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_COLORS[status] ?? "bg-slate-100 text-slate-700")}>{labelize(status)}</span>;
}
export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}</div>
      {action}
    </div>
  );
}
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-lg bg-slate-200", className ?? "h-4 w-full")} />;
}
export function TableSkeleton({ rows = 5 }: { rows?: number }) {
  return <div role="status" aria-label="Loading" className="space-y-3 p-4">{Array.from({ length: rows }).map((_, i) => <Skeleton key={i} className="h-10 w-full" />)}</div>;
}
export function EmptyState({ title, message, action }: { title: string; message?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
      <Inbox className="h-10 w-10 text-slate-300" aria-hidden />
      <p className="font-medium text-slate-700">{title}</p>
      {message ? <p className="max-w-sm text-sm text-slate-500">{message}</p> : null}{action}
    </div>
  );
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <AlertTriangle className="h-10 w-10 text-red-400" aria-hidden />
      <p className="max-w-md text-sm text-slate-600">{message}</p>
      {onRetry ? <Button variant="secondary" onClick={onRetry}><RefreshCw className="h-4 w-4" /> Retry</Button> : null}
    </div>
  );
}
export function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid grid-cols-3 gap-2 py-2 text-sm">
      <dt className="font-medium text-slate-500">{label}</dt>
      <dd className="col-span-2 text-slate-900">{value === null || value === undefined || value === "" ? "—" : value}</dd>
    </div>
  );
}
