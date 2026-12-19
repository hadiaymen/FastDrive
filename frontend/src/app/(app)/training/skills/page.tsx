"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Pencil, Plus } from "lucide-react";
import { trainingService } from "@/services/training";
import { toast } from "@/stores/toast";
import { getApiError, labelize } from "@/utils/format";
import {
  Button, Card, EmptyState, Input, PageHeader, Select, StatusPill, Textarea,
} from "@/components/ui/primitives";
import { CheckboxField, FormError, FormField } from "@/components/forms/fields";
import { Dialog } from "@/components/dialogs/dialog";
import { FilterSelect } from "@/components/tables/data-table";
import { QueryPlaceholder, SectionCard, useInvalidateTraining, useTrainingRole } from "@/features/training/shared";
import type { DrivingSkill, SkillCategory } from "@/types/training";

function CategoryForm({ initial, onDone, onCancel }: {
  initial?: SkillCategory; onDone: () => void; onCancel: () => void;
}) {
  const invalidate = useInvalidateTraining();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [vehicleType, setVehicleType] = useState(initial?.vehicle_type ?? "");
  const [displayOrder, setDisplayOrder] = useState(String(initial?.display_order ?? 0));
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Category name is required."); return; }
    setSaving(true); setError(null);
    const body = {
      name: name.trim(), description: description.trim() || null,
      vehicle_type: vehicleType || null,
      display_order: Number(displayOrder) || 0, is_active: isActive,
    };
    try {
      if (initial) await trainingService.updateSkillCategory(initial.id, body);
      else await trainingService.createSkillCategory(body);
      toast.success(initial ? "Category updated." : "Category created.");
      invalidate(); onDone();
    } catch (err) { setError(getApiError(err).detail); } finally { setSaving(false); }
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error ? <FormError message={error} /> : null}
      <FormField label="Category name" htmlFor="category-name" required>
        <Input id="category-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Vehicle Control" />
      </FormField>
      <FormField label="Description" htmlFor="category-description">
        <Textarea id="category-description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Vehicle type" htmlFor="category-vehicle-type">
          <Select id="category-vehicle-type" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)}>
            <option value="">Both car and two-wheeler</option>
            <option value="car">Car</option>
            <option value="two_wheeler">Two-Wheeler</option>
          </Select>
        </FormField>
        <FormField label="Display order" htmlFor="category-display-order">
          <Input id="category-display-order" type="number" value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} />
        </FormField>
      </div>
      <CheckboxField label="Active" htmlFor="category-active" checked={isActive}
        onChange={(e) => setIsActive(e.target.checked)} />
      <div className="flex gap-3">
        <Button type="submit" loading={saving}>{initial ? "Save category" : "Create category"}</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

function SkillForm({ category, initial, onDone, onCancel }: {
  category: SkillCategory; initial?: DrivingSkill; onDone: () => void; onCancel: () => void;
}) {
  const invalidate = useInvalidateTraining();
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [isEssential, setIsEssential] = useState(initial?.is_essential ?? false);
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [displayOrder, setDisplayOrder] = useState(String(initial?.display_order ?? 0));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Skill name is required."); return; }
    setSaving(true); setError(null);
    const body = {
      name: name.trim(), description: description.trim() || null,
      is_essential: isEssential, is_active: isActive,
      display_order: Number(displayOrder) || 0,
    };
    try {
      if (initial) await trainingService.updateSkill(initial.id, body);
      else await trainingService.createSkill(category.id, body);
      toast.success(initial ? "Skill updated." : "Skill created.");
      invalidate(); onDone();
    } catch (err) { setError(getApiError(err).detail); } finally { setSaving(false); }
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error ? <FormError message={error} /> : null}
      <p className="text-sm text-slate-500">Category: {category.name}</p>
      <FormField label="Skill name" htmlFor="skill-name" required>
        <Input id="skill-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Mirror usage" />
      </FormField>
      <FormField label="Description" htmlFor="skill-description">
        <Textarea id="skill-description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormField>
      <FormField label="Display order" htmlFor="skill-display-order">
        <Input id="skill-display-order" type="number" value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} />
      </FormField>
      <div className="flex flex-wrap gap-5">
        <CheckboxField label="Essential skill" htmlFor="skill-essential" checked={isEssential}
          onChange={(e) => setIsEssential(e.target.checked)} />
        <CheckboxField label="Active" htmlFor="skill-active" checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)} />
      </div>
      <div className="flex gap-3">
        <Button type="submit" loading={saving}>{initial ? "Save skill" : "Create skill"}</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export default function SkillTemplatesPage() {
  const { isStaff } = useTrainingRole();
  const [vehicleType, setVehicleType] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [categoryDialog, setCategoryDialog] = useState<{ open: boolean; initial?: SkillCategory }>({ open: false });
  const [skillDialog, setSkillDialog] = useState<{ category: SkillCategory; initial?: DrivingSkill } | null>(null);
  const query = useQuery({
    queryKey: ["skill-categories", vehicleType, includeInactive],
    queryFn: () => trainingService.skillCategories({
      vehicle_type: vehicleType || undefined,
      include_inactive: includeInactive || undefined,
    }),
  });
  return (
    <div>
      <Link href="/training" className="mb-3 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-800">
        <ArrowLeft className="h-4 w-4" /> Back to training
      </Link>
      <PageHeader title="Skill templates"
        subtitle="Categories and skills instructors assess learners against. Essential skills feed the readiness criteria."
        action={isStaff ? (
          <Button onClick={() => setCategoryDialog({ open: true })}><Plus className="h-4 w-4" /> New category</Button>
        ) : undefined} />
      <Card className="mb-6 flex flex-wrap items-end gap-3 p-4">
        <FilterSelect label="Filter by vehicle type" value={vehicleType} onChange={setVehicleType}
          options={[
            { value: "", label: "All vehicle types" },
            { value: "car", label: "Car" },
            { value: "two_wheeler", label: "Two-Wheeler" },
          ]} />
        {isStaff ? (
          <CheckboxField label="Include inactive" htmlFor="include-inactive" checked={includeInactive}
            onChange={(e) => setIncludeInactive(e.target.checked)} />
        ) : null}
      </Card>
      {query.isLoading || query.isError ? (
        <Card className="p-5">
          <QueryPlaceholder isLoading={query.isLoading} isError={query.isError}
            error={query.error} onRetry={() => query.refetch()} />
        </Card>
      ) : (query.data ?? []).length === 0 ? (
        <Card><EmptyState title="No skill categories" message="Skill categories will appear here." /></Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {(query.data ?? []).map((category) => (
            <SectionCard key={category.id} title={category.name}
              subtitle={[
                category.vehicle_type ? labelize(category.vehicle_type) : "Car & two-wheeler",
                category.description ?? "",
              ].filter(Boolean).join(" · ")}
              action={isStaff ? (
                <div className="flex gap-2">
                  <Button variant="secondary" onClick={() => setCategoryDialog({ open: true, initial: category })}>
                    <Pencil className="h-4 w-4" /> Edit
                  </Button>
                  <Button variant="secondary" onClick={() => setSkillDialog({ category })}>
                    <Plus className="h-4 w-4" /> Add skill
                  </Button>
                </div>
              ) : undefined}>
              {!category.is_active ? <p className="mb-2"><StatusPill status="inactive" /></p> : null}
              {category.skills.length === 0 ? (
                <EmptyState title="No skills in this category" />
              ) : (
                <ul className="divide-y divide-slate-100">
                  {category.skills.map((skill) => (
                    <li key={skill.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-slate-900">{skill.name}</p>
                        {skill.description ? <p className="text-xs text-slate-500">{skill.description}</p> : null}
                      </div>
                      {skill.is_essential ? (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-700">Essential</span>
                      ) : null}
                      {!skill.is_active ? <StatusPill status="inactive" /> : null}
                      {isStaff ? (
                        <Button variant="ghost" onClick={() => setSkillDialog({ category, initial: skill })}
                          aria-label={`Edit skill ${skill.name}`}>
                          <Pencil className="h-4 w-4" /> Edit
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>
          ))}
        </div>
      )}
      <Dialog open={categoryDialog.open}
        title={categoryDialog.initial ? "Edit category" : "New skill category"}
        onClose={() => setCategoryDialog({ open: false })}>
        <CategoryForm initial={categoryDialog.initial}
          onDone={() => setCategoryDialog({ open: false })}
          onCancel={() => setCategoryDialog({ open: false })} />
      </Dialog>
      <Dialog open={Boolean(skillDialog)}
        title={skillDialog?.initial ? "Edit skill" : "New skill"}
        onClose={() => setSkillDialog(null)}>
        {skillDialog ? (
          <SkillForm category={skillDialog.category} initial={skillDialog.initial}
            onDone={() => setSkillDialog(null)} onCancel={() => setSkillDialog(null)} />
        ) : null}
      </Dialog>
    </div>
  );
}
