
"use client";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { courseService } from "@/services";
import { useCourses } from "@/hooks/queries";
import { useAuthStore } from "@/stores/auth";
import { getApiError, rupeesToPaise } from "@/utils/format";
import type { Course } from "@/types";
import { toast } from "@/stores/toast";
import { Button, Card, EmptyState, ErrorState, Input, PageHeader, Skeleton, Textarea } from "@/components/ui/primitives";
import { Dialog } from "@/components/dialogs/dialog";
import { CheckboxField, FormError, FormField } from "@/components/forms/fields";
import { CourseCard } from "@/features/courses/course-card";

function CourseEditForm({ course, onDone, onCancel }: { course: Course; onDone: () => void; onCancel: () => void }) {
  const [name, setName] = useState(course.name);
  const [description, setDescription] = useState(course.description ?? "");
  const [priceRupees, setPriceRupees] = useState(String(course.price_paise / 100));
  const [minAge, setMinAge] = useState(String(course.min_age_years));
  const [isActive, setIsActive] = useState(course.is_active);
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({
    mutationFn: () => courseService.update(course.id, {
      name: name.trim(), description: description.trim() || null,
      price_paise: rupeesToPaise(Number(priceRupees)), min_age_years: Number(minAge), is_active: isActive,
    }),
    onSuccess: onDone,
    onError: (e) => setError(getApiError(e).detail),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Course name is required."); return; }
    if (!(Number(priceRupees) > 0)) { setError("Price must be greater than zero."); return; }
    if (!(Number(minAge) >= 0)) { setError("Minimum age must be a valid number."); return; }
    setError(null); mutation.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      {error ? <FormError message={error} /> : null}
      <FormField label="Course name" htmlFor="course_name" required><Input id="course_name" value={name} onChange={(e) => setName(e.target.value)} /></FormField>
      <FormField label="Description" htmlFor="course_description"><Textarea id="course_description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} /></FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label={`Price (₹)${course.billing_note ? ` ${course.billing_note}` : ""}`} htmlFor="course_price" required>
          <Input id="course_price" type="number" min="0" step="1" value={priceRupees} onChange={(e) => setPriceRupees(e.target.value)} /></FormField>
        <FormField label="Minimum age (years)" htmlFor="course_min_age" required hint="Configurable eligibility rule for this course.">
          <Input id="course_min_age" type="number" min="0" step="1" value={minAge} onChange={(e) => setMinAge(e.target.value)} /></FormField>
      </div>
      <CheckboxField label="Course is active (available for enrollment)" htmlFor="course_active" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        <Button type="submit" loading={mutation.isPending}>Save course</Button>
      </div>
    </form>
  );
}

export default function CoursesPage() {
  const user = useAuthStore((s) => s.user);
  const isOwner = user?.role === "owner";
  const queryClient = useQueryClient();
  const courses = useCourses();
  const [editing, setEditing] = useState<Course | null>(null);
  const sorted = [...(courses.data ?? [])].sort((a, b) => a.sort_order - b.sort_order);
  return (
    <div>
      <PageHeader title="Courses" subtitle="FirstGear course catalogue and pricing" />
      {courses.isLoading ? (
        <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4" role="status" aria-label="Loading courses">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-80 w-full" />)}
        </div>
      ) : courses.isError ? <Card><ErrorState message={getApiError(courses.error).detail} onRetry={() => courses.refetch()} /></Card>
        : sorted.length === 0 ? <Card><EmptyState title="No courses available" message="Courses will appear here once they are set up." /></Card>
        : (
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {sorted.map((course) => <CourseCard key={course.id} course={course} canEdit={isOwner} onEdit={setEditing} />)}
          </div>
        )}
      <Dialog open={Boolean(editing)} title={editing ? `Edit ${editing.name}` : "Edit course"} onClose={() => setEditing(null)}>
        {editing ? <CourseEditForm course={editing} onCancel={() => setEditing(null)} onDone={() => {
          setEditing(null); toast.success("Course updated.");
          queryClient.invalidateQueries({ queryKey: ["courses"] });
        }} /> : null}
      </Dialog>
    </div>
  );
}
