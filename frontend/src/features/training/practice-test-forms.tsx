"use client";
import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Plus, Trash2, XCircle } from "lucide-react";
import { practiceTestService } from "@/services/training";
import { toast } from "@/stores/toast";
import { formatDateTime, getApiError, labelize } from "@/utils/format";
import {
  Button, Card, EmptyState, Input, Select, StatusPill, Textarea, cn,
} from "@/components/ui/primitives";
import { CheckboxField, FormError, FormField } from "@/components/forms/fields";
import {
  DIFFICULTY_LEVELS,
  type AttemptResult, type PracticeTest, type TheoryCategory, type TheoryQuestion,
} from "@/types/training";
import { InternalPracticeNote, SectionCard, formatPercent, useInvalidateTraining } from "./shared";

export function PracticeTestForm({ initial, categories, onDone, onCancel }: {
  initial?: PracticeTest; categories: TheoryCategory[];
  onDone: () => void; onCancel: () => void;
}) {
  const invalidate = useInvalidateTraining();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [duration, setDuration] = useState(String(initial?.duration_minutes ?? 20));
  const [questionCount, setQuestionCount] = useState(String(initial?.question_count ?? 15));
  const [passing, setPassing] = useState(String(initial?.passing_percentage ?? 60));
  const [difficulty, setDifficulty] = useState(initial?.difficulty_level ?? "");
  const [categoryIds, setCategoryIds] = useState<string[]>(initial?.category_ids ?? []);
  const [randomize, setRandomize] = useState(initial?.randomize_questions ?? true);
  const [showExplanations, setShowExplanations] = useState(initial?.show_explanations ?? true);
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError("Test title is required."); return; }
    const durationNum = Number(duration); const countNum = Number(questionCount); const passNum = Number(passing);
    if (!Number.isFinite(durationNum) || durationNum <= 0) { setError("Duration must be at least 1 minute."); return; }
    if (!Number.isFinite(countNum) || countNum <= 0) { setError("Question count must be at least 1."); return; }
    if (!Number.isFinite(passNum) || passNum < 0 || passNum > 100) { setError("Passing percentage must be between 0 and 100."); return; }
    setSaving(true); setError(null);
    const body = {
      title: title.trim(), description: description.trim() || null,
      duration_minutes: durationNum, question_count: countNum,
      passing_percentage: passNum, difficulty_level: difficulty || null,
      category_ids: categoryIds, randomize_questions: randomize,
      show_explanations: showExplanations, is_active: isActive,
    };
    try {
      if (initial) await practiceTestService.update(initial.id, body);
      else await practiceTestService.create(body);
      toast.success(initial ? "Practice test updated." : "Practice test created.");
      invalidate(); onDone();
    } catch (err) { setError(getApiError(err).detail); } finally { setSaving(false); }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error ? <FormError message={error} /> : null}
      <InternalPracticeNote />
      <FormField label="Title" htmlFor="test-title" required>
        <Input id="test-title" value={title} onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Traffic Signs & Rules Practice" />
      </FormField>
      <FormField label="Description" htmlFor="test-description"
        hint="State clearly that this is internal practice, not an official RTO exam.">
        <Textarea id="test-description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField label="Duration (minutes)" htmlFor="test-duration" required>
          <Input id="test-duration" type="number" min={1} value={duration} onChange={(e) => setDuration(e.target.value)} />
        </FormField>
        <FormField label="Questions" htmlFor="test-question-count" required>
          <Input id="test-question-count" type="number" min={1} value={questionCount} onChange={(e) => setQuestionCount(e.target.value)} />
        </FormField>
        <FormField label="Pass mark (%)" htmlFor="test-passing" required>
          <Input id="test-passing" type="number" min={0} max={100} value={passing} onChange={(e) => setPassing(e.target.value)} />
        </FormField>
      </div>
      <FormField label="Difficulty" htmlFor="test-difficulty">
        <Select id="test-difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
          <option value="">Any difficulty</option>
          {DIFFICULTY_LEVELS.map((d) => <option key={d} value={d}>{labelize(d)}</option>)}
        </Select>
      </FormField>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-slate-700">Question categories</legend>
        {categories.length === 0 ? (
          <p className="text-sm text-slate-500">No categories yet — questions from all categories will be used.</p>
        ) : (
          <div className="flex flex-wrap gap-4">
            {categories.map((category) => (
              <CheckboxField key={category.id} label={category.name}
                htmlFor={`test-category-${category.id}`}
                checked={categoryIds.includes(category.id)}
                onChange={(e) => setCategoryIds((ids) =>
                  e.target.checked ? [...ids, category.id] : ids.filter((id) => id !== category.id))} />
            ))}
          </div>
        )}
        <p className="mt-1 text-xs text-slate-400">Leave all unchecked to use questions from every category.</p>
      </fieldset>
      <div className="flex flex-wrap gap-5">
        <CheckboxField label="Randomize questions" htmlFor="test-randomize" checked={randomize}
          onChange={(e) => setRandomize(e.target.checked)} />
        <CheckboxField label="Show explanations after submit" htmlFor="test-explanations" checked={showExplanations}
          onChange={(e) => setShowExplanations(e.target.checked)} />
        <CheckboxField label="Active" htmlFor="test-active" checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)} />
      </div>
      <div className="flex gap-3">
        <Button type="submit" loading={saving}>{initial ? "Save test" : "Create test"}</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export function TheoryCategoryForm({ onDone, onCancel }: { onDone: () => void; onCancel: () => void }) {
  const invalidate = useInvalidateTraining();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [displayOrder, setDisplayOrder] = useState("0");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) { setError("Category name is required."); return; }
    setSaving(true); setError(null);
    try {
      await practiceTestService.createCategory({
        name: name.trim(), description: description.trim() || null,
        display_order: Number(displayOrder) || 0, is_active: true,
      });
      toast.success("Theory category created.");
      invalidate(); onDone();
    } catch (err) { setError(getApiError(err).detail); } finally { setSaving(false); }
  };
  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error ? <FormError message={error} /> : null}
      <FormField label="Category name" htmlFor="theory-category-name" required>
        <Input id="theory-category-name" value={name} onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Traffic Signs" />
      </FormField>
      <FormField label="Description" htmlFor="theory-category-description">
        <Textarea id="theory-category-description" rows={2} value={description} onChange={(e) => setDescription(e.target.value)} />
      </FormField>
      <FormField label="Display order" htmlFor="theory-category-order">
        <Input id="theory-category-order" type="number" value={displayOrder} onChange={(e) => setDisplayOrder(e.target.value)} />
      </FormField>
      <div className="flex gap-3">
        <Button type="submit" loading={saving}>Create category</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

interface OptionDraft { option_text: string; is_correct: boolean; }

export function TheoryQuestionForm({ initial, categories, onDone, onCancel }: {
  initial?: TheoryQuestion; categories: TheoryCategory[];
  onDone: () => void; onCancel: () => void;
}) {
  const invalidate = useInvalidateTraining();
  const [categoryId, setCategoryId] = useState(initial?.category_id ?? categories[0]?.id ?? "");
  const [questionText, setQuestionText] = useState(initial?.question_text ?? "");
  const [imageUrl, setImageUrl] = useState(initial?.question_image_url ?? "");
  const [difficulty, setDifficulty] = useState(initial?.difficulty_level ?? "beginner");
  const [explanation, setExplanation] = useState(initial?.explanation ?? "");
  const [isActive, setIsActive] = useState(initial?.is_active ?? true);
  const [options, setOptions] = useState<OptionDraft[]>(
    initial?.options?.length
      ? initial.options.map((o) => ({ option_text: o.option_text, is_correct: Boolean(o.is_correct) }))
      : [
          { option_text: "", is_correct: true }, { option_text: "", is_correct: false },
          { option_text: "", is_correct: false }, { option_text: "", is_correct: false },
        ],
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!categoryId) { setError("Select a category."); return; }
    if (!questionText.trim()) { setError("Question text is required."); return; }
    const filled = options.filter((o) => o.option_text.trim());
    if (filled.length < 2) { setError("Add at least two answer options."); return; }
    const correctCount = filled.filter((o) => o.is_correct).length;
    if (correctCount !== 1) {
      setError(`Exactly one option must be marked correct (currently ${correctCount}).`);
      return;
    }
    setSaving(true); setError(null);
    const body = {
      category_id: categoryId, question_text: questionText.trim(),
      question_image_url: imageUrl.trim() || null, difficulty_level: difficulty,
      explanation: explanation.trim() || null, is_active: isActive,
      options: filled.map((o) => ({ option_text: o.option_text.trim(), is_correct: o.is_correct })),
    };
    try {
      if (initial) await practiceTestService.updateQuestion(initial.id, body);
      else await practiceTestService.createQuestion(body);
      toast.success(initial ? "Question updated." : "Question created.");
      invalidate(); onDone();
    } catch (err) { setError(getApiError(err).detail); } finally { setSaving(false); }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      {error ? <FormError message={error} /> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="Category" htmlFor="question-category" required>
          <Select id="question-category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">Select category</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </FormField>
        <FormField label="Difficulty" htmlFor="question-difficulty" required>
          <Select id="question-difficulty" value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}>
            {DIFFICULTY_LEVELS.map((d) => <option key={d} value={d}>{labelize(d)}</option>)}
          </Select>
        </FormField>
      </div>
      <FormField label="Question" htmlFor="question-text" required>
        <Textarea id="question-text" rows={2} value={questionText} onChange={(e) => setQuestionText(e.target.value)} />
      </FormField>
      <FormField label="Question image URL" htmlFor="question-image-url">
        <Input id="question-image-url" value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="https://…" />
      </FormField>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-slate-700">
          Answer options — mark exactly one as correct
        </legend>
        {options.map((option, index) => (
          <div key={index} className="flex items-center gap-2">
            <input type="radio" name="correct-option" id={`option-correct-${index}`}
              aria-label={`Mark option ${index + 1} correct`}
              checked={option.is_correct}
              onChange={() => setOptions((opts) => opts.map((o, i) => ({ ...o, is_correct: i === index })))}
              className="h-4 w-4 shrink-0 accent-emerald-600" />
            <label htmlFor={`option-text-${index}`} className="sr-only">Option {index + 1}</label>
            <Input id={`option-text-${index}`} value={option.option_text}
              placeholder={`Option ${index + 1}${option.is_correct ? " (correct)" : ""}`}
              onChange={(e) => setOptions((opts) => opts.map((o, i) =>
                i === index ? { ...o, option_text: e.target.value } : o))} />
            {options.length > 2 ? (
              <Button type="button" variant="ghost" aria-label={`Remove option ${index + 1}`}
                onClick={() => setOptions((opts) => opts.filter((_, i) => i !== index))}>
                <Trash2 className="h-4 w-4" />
              </Button>
            ) : null}
          </div>
        ))}
        {options.length < 6 ? (
          <Button type="button" variant="secondary"
            onClick={() => setOptions((opts) => [...opts, { option_text: "", is_correct: false }])}>
            <Plus className="h-4 w-4" /> Add option
          </Button>
        ) : null}
      </fieldset>
      <FormField label="Explanation" htmlFor="question-explanation"
        hint="Shown to learners after submitting, when the test allows explanations.">
        <Textarea id="question-explanation" rows={2} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
      </FormField>
      <CheckboxField label="Active" htmlFor="question-active" checked={isActive}
        onChange={(e) => setIsActive(e.target.checked)} />
      <div className="flex gap-3">
        <Button type="submit" loading={saving}>{initial ? "Save question" : "Create question"}</Button>
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
      </div>
    </form>
  );
}

export function AttemptResultView({ result }: { result: AttemptResult }) {
  const passed = result.result_status === "passed";
  return (
    <div className="space-y-6">
      <InternalPracticeNote />
      <Card className="p-6 text-center">
        <p className="text-sm text-slate-500">{result.test_title} — internal practice result</p>
        <p className="mt-2 text-4xl font-bold text-slate-900">{formatPercent(result.score_percentage)}</p>
        <p className="mt-2 flex items-center justify-center gap-2">
          {result.result_status ? <StatusPill status={result.result_status} /> : null}
          <StatusPill status={result.attempt_status} />
          <span className="text-sm text-slate-500">Pass mark {formatPercent(result.passing_percentage)}</span>
        </p>
        <p className={cn("mt-2 text-sm font-medium", passed ? "text-emerald-700" : "text-red-700")}>
          {result.attempt_status === "expired"
            ? "Time ran out — this attempt was scored from the answers submitted."
            : passed ? "Well done — you passed this practice test." : "Not passed yet — review the explanations and try again."}
        </p>
        <div className="mx-auto mt-5 grid max-w-lg grid-cols-3 gap-3 text-center">
          <div className="rounded-lg bg-emerald-50 p-3">
            <p className="text-xl font-bold text-emerald-800">{result.correct_answers}</p>
            <p className="text-xs text-emerald-700">Correct</p>
          </div>
          <div className="rounded-lg bg-red-50 p-3">
            <p className="text-xl font-bold text-red-800">{result.incorrect_answers}</p>
            <p className="text-xs text-red-700">Incorrect</p>
          </div>
          <div className="rounded-lg bg-slate-100 p-3">
            <p className="text-xl font-bold text-slate-800">{result.unanswered_questions}</p>
            <p className="text-xs text-slate-600">Unanswered</p>
          </div>
        </div>
        <p className="mt-4 text-xs text-slate-400">
          {result.total_questions} questions
          {result.time_taken_seconds != null
            ? ` · time taken ${Math.floor(result.time_taken_seconds / 60)}m ${result.time_taken_seconds % 60}s` : ""}
          {result.submitted_at ? ` · submitted ${formatDateTime(result.submitted_at)}` : ""}
        </p>
      </Card>

      {result.category_performance?.length ? (
        <SectionCard title="Category performance">
          <ul className="space-y-2">
            {result.category_performance.map((c) => (
              <li key={c.category_name} className="flex items-center gap-3 text-sm">
                <span className="min-w-0 flex-1 text-slate-700">{c.category_name}</span>
                <span className="h-2 w-32 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <span className="block h-full bg-amber-500"
                    style={{ width: c.total ? `${Math.round((c.correct / c.total) * 100)}%` : "0%" }} />
                </span>
                <span className="font-medium text-slate-900">{c.correct} / {c.total}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}

      {result.review && result.review.length > 0 ? (
        <SectionCard title="Review answers">
          <ol className="space-y-5">
            {result.review.map((item, index) => (
              <li key={item.question_id} className="border-b border-slate-100 pb-4 last:border-0">
                <p className="flex items-start gap-2 font-medium text-slate-900">
                  {item.is_correct
                    ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" aria-label="Correct" />
                    : <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-500" aria-label="Incorrect or unanswered" />}
                  <span>{index + 1}. {item.question_text}</span>
                </p>
                {item.category_name ? <p className="ml-7 text-xs text-slate-400">{item.category_name}</p> : null}
                <ul className="ml-7 mt-2 space-y-1 text-sm">
                  {(item.options ?? []).map((option) => {
                    const optionId = option.option_id ?? option.id;
                    const isCorrect = optionId === item.correct_option_id;
                    const isSelected = optionId === item.selected_option_id;
                    return (
                      <li key={optionId ?? option.option_text}
                        className={cn("rounded-lg px-3 py-1.5",
                          isCorrect ? "bg-emerald-50 font-medium text-emerald-900"
                            : isSelected ? "bg-red-50 text-red-900" : "text-slate-600")}>
                        {option.option_text}
                        {isCorrect ? " ✓ correct answer" : isSelected ? " — your answer" : ""}
                      </li>
                    );
                  })}
                </ul>
                {item.selected_option_id === null ? (
                  <p className="ml-7 mt-1 text-xs text-slate-500">You did not answer this question.</p>
                ) : null}
                {item.explanation ? (
                  <p className="ml-7 mt-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-900">{item.explanation}</p>
                ) : null}
              </li>
            ))}
          </ol>
        </SectionCard>
      ) : (
        <Card>
          <EmptyState title="Answer review not available"
            message="Explanations are turned off for this practice test, or the review is not available yet." />
        </Card>
      )}
      <div className="flex flex-wrap gap-3">
        <Link href="/practice-tests"><Button variant="secondary">Back to practice tests</Button></Link>
        <Link href={`/practice-tests/${result.test_id}`}><Button>View test</Button></Link>
      </div>
    </div>
  );
}
