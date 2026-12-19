
"use client";
import React from "react";
import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export function FormField({ label, htmlFor, error, required, children, hint }: {
  label: string; htmlFor: string; error?: string; required?: boolean; children: React.ReactNode; hint?: string;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-slate-700">
        {label}{required ? <span className="text-red-500"> *</span> : null}
      </label>
      {children}
      {hint && !error ? <p className="mt-1 text-xs text-slate-400">{hint}</p> : null}
      {error ? <p role="alert" className="mt-1 text-xs text-red-600">{error}</p> : null}
    </div>
  );
}
export function CheckboxField({ label, htmlFor, ...rest }: { label: string; htmlFor: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label htmlFor={htmlFor} className="flex cursor-pointer items-center gap-2 text-sm text-slate-700">
      <input id={htmlFor} type="checkbox" className="h-4 w-4 rounded border-slate-300 accent-amber-500" {...rest} />{label}
    </label>
  );
}
/** Duplicate-409 banner: message + link to existing record + optional force-create. */
export function DuplicateAlert({ detail, existingHref, existingLabel, onForce, forcing }: {
  detail: string; existingHref?: string; existingLabel?: string; onForce?: () => void; forcing?: boolean;
}) {
  return (
    <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
      <p className="flex items-start gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /><span>{detail}</span></p>
      <div className="mt-3 flex flex-wrap gap-2">
        {existingHref ? <Link href={existingHref} className="rounded-lg bg-white px-3 py-1.5 font-medium text-amber-900 ring-1 ring-amber-300 hover:bg-amber-100">{existingLabel ?? "View existing record"}</Link> : null}
        {onForce ? <Button type="button" variant="secondary" loading={forcing} onClick={onForce}>Create anyway</Button> : null}
      </div>
    </div>
  );
}
export function FormError({ message }: { message: string }) {
  return <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{message}</div>;
}
