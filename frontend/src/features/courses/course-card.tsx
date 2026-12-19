
"use client";
import { Check, Clock, GraduationCap } from "lucide-react";
import type { Course } from "@/types";
import { formatPaise, labelize } from "@/utils/format";
import { Button, Card } from "@/components/ui/primitives";

export function CourseCard({ course, canEdit, onEdit }: { course: Course; canEdit?: boolean; onEdit?: (c: Course) => void }) {
  return (
    <Card className={`flex flex-col p-6 ${course.is_active ? "" : "opacity-60"}`}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="text-lg font-bold text-slate-900">{course.name}</h2>
        {!course.is_active ? <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-medium text-slate-600">Inactive</span> : null}
      </div>
      {course.description ? <p className="mt-1 text-sm text-slate-500">{course.description}</p> : null}
      <p className="mt-4 text-3xl font-bold text-slate-900">
        {course.price_display || formatPaise(course.price_paise)}
        {course.billing_note && !(course.price_display ?? "").includes(course.billing_note)
          ? <span className="ml-1 text-sm font-medium text-slate-500">{course.billing_note}</span> : null}
      </p>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
        {course.lessons_count ? <span className="inline-flex items-center gap-1"><GraduationCap className="h-4 w-4" /> {course.lessons_count} lessons</span> : null}
        {course.lesson_duration_minutes ? <span className="inline-flex items-center gap-1"><Clock className="h-4 w-4" /> {course.lesson_duration_minutes} min per lesson</span> : null}
        <span>Min. age {course.min_age_years}</span>
        {course.vehicle_type ? <span>{labelize(course.vehicle_type)}</span> : null}
        {course.extra_lesson_price_paise != null ? <span>Extra lesson {formatPaise(course.extra_lesson_price_paise)}</span> : null}
      </div>
      <ul className="mt-4 flex-1 space-y-2 text-sm text-slate-700">
        {(course.features ?? []).map((f) => (
          <li key={f} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />{f}</li>
        ))}
      </ul>
      {canEdit && onEdit ? <Button variant="secondary" className="mt-5" onClick={() => onEdit(course)}>Edit course</Button> : null}
    </Card>
  );
}
