"use client";
import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Clock, ListChecks, Pencil, Plus, Target } from "lucide-react";
import { practiceTestService } from "@/services/training";
import { labelize } from "@/utils/format";
import {
  Button, Card, EmptyState, PageHeader, StatusPill, cn,
} from "@/components/ui/primitives";
import { Dialog } from "@/components/dialogs/dialog";
import { FilterSelect, Pagination, SearchInput } from "@/components/tables/data-table";
import {
  PracticeTestForm, TheoryCategoryForm, TheoryQuestionForm,
} from "@/features/training/practice-test-forms";
import {
  InternalPracticeNote, QueryPlaceholder, SectionCard, formatPercent, useTrainingRole,
} from "@/features/training/shared";
import type { PracticeTest, TheoryQuestion } from "@/types/training";

function TestList({ isStaff, onEdit }: { isStaff: boolean; onEdit: (t: PracticeTest) => void }) {
  const query = useQuery({ queryKey: ["practice-tests"], queryFn: () => practiceTestService.list() });
  const categories = useQuery({ queryKey: ["theory-categories"], queryFn: () => practiceTestService.categories() });
  const categoryName = (id: string) => categories.data?.find((c) => c.id === id)?.name ?? id;
  if (query.isLoading || query.isError) {
    return (
      <Card className="p-5">
        <QueryPlaceholder isLoading={query.isLoading} isError={query.isError}
          error={query.error} onRetry={() => query.refetch()} />
      </Card>
    );
  }
  if ((query.data ?? []).length === 0) {
    return <Card><EmptyState title="No practice tests yet" message="Internal practice tests will appear here once staff publish them." /></Card>;
  }
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {(query.data ?? []).map((test) => (
        <Card key={test.id} className="flex flex-col p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <h2 className="font-semibold text-slate-900">{test.title}</h2>
            <div className="flex gap-1.5">
              {!test.is_active ? <StatusPill status="inactive" /> : null}
              {test.difficulty_level ? <StatusPill status={test.difficulty_level} /> : null}
            </div>
          </div>
          {test.description ? <p className="mt-1 text-sm text-slate-600">{test.description}</p> : null}
          <ul className="mt-3 space-y-1 text-sm text-slate-600">
            <li className="flex items-center gap-2"><Clock className="h-4 w-4 text-slate-400" aria-hidden /> {test.duration_minutes} minutes</li>
            <li className="flex items-center gap-2"><ListChecks className="h-4 w-4 text-slate-400" aria-hidden /> {test.question_count} questions{test.available_questions != null ? ` (${test.available_questions} available in the bank)` : ""}</li>
            <li className="flex items-center gap-2"><Target className="h-4 w-4 text-slate-400" aria-hidden /> Pass mark {formatPercent(test.passing_percentage)}</li>
          </ul>
          {test.category_ids?.length ? (
            <p className="mt-2 text-xs text-slate-400">
              Categories: {test.category_ids.map(categoryName).join(", ")}
            </p>
          ) : null}
          {test.my_attempts != null ? (
            <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
              {test.my_attempts === 0
                ? "You have not attempted this test yet."
                : `${test.my_attempts} attempt${test.my_attempts === 1 ? "" : "s"} · best ${formatPercent(test.my_best_score_percentage)} · latest ${formatPercent(test.my_latest_score_percentage)}`}
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2 pt-1">
            <Link href={`/practice-tests/${test.id}`}><Button>View test</Button></Link>
            {isStaff ? (
              <Button variant="secondary" onClick={() => onEdit(test)}>
                <Pencil className="h-4 w-4" /> Edit
              </Button>
            ) : null}
          </div>
        </Card>
      ))}
    </div>
  );
}

function QuestionBank({ onEdit }: { onEdit: (q: TheoryQuestion) => void }) {
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [page, setPage] = useState(1);
  const categories = useQuery({ queryKey: ["theory-categories"], queryFn: () => practiceTestService.categories() });
  const query = useQuery({
    queryKey: ["theory-questions", search, categoryId, page],
    queryFn: () => practiceTestService.questions({
      search: search || undefined, category_id: categoryId || undefined, page, page_size: 20,
    }),
  });
  return (
    <SectionCard title="Question bank">
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }}
          placeholder="Search questions" label="Search questions" />
        <FilterSelect label="Filter by category" value={categoryId}
          onChange={(v) => { setCategoryId(v); setPage(1); }}
          options={[{ value: "", label: "All categories" },
            ...(categories.data ?? []).map((c) => ({ value: c.id, label: c.name }))]} />
      </div>
      {query.isLoading || query.isError ? (
        <QueryPlaceholder isLoading={query.isLoading} isError={query.isError}
          error={query.error} onRetry={() => query.refetch()} />
      ) : (query.data?.items ?? []).length === 0 ? (
        <EmptyState title="No questions found" message="Add questions to build the internal practice bank." />
      ) : (
        <>
          <ul className="divide-y divide-slate-100">
            {(query.data?.items ?? []).map((question) => (
              <li key={question.id} className="flex flex-wrap items-start gap-x-4 gap-y-1 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-900">{question.question_text}</p>
                  <p className="text-xs text-slate-500">
                    {question.category_name ?? categories.data?.find((c) => c.id === question.category_id)?.name ?? ""}
                    {" · "}{labelize(question.difficulty_level)}
                    {" · "}{question.options?.length ?? 0} options
                    {question.options?.find((o) => o.is_correct)
                      ? ` · correct: ${question.options.find((o) => o.is_correct)?.option_text}` : ""}
                  </p>
                </div>
                {!question.is_active ? <StatusPill status="inactive" /> : null}
                <Button variant="secondary" onClick={() => onEdit(question)}
                  aria-label={`Edit question ${question.question_text}`}>
                  <Pencil className="h-4 w-4" /> Edit
                </Button>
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

export default function PracticeTestsPage() {
  const { isStaff } = useTrainingRole();
  const [tab, setTab] = useState<"tests" | "questions" | "categories">("tests");
  const [testDialog, setTestDialog] = useState<{ open: boolean; initial?: PracticeTest }>({ open: false });
  const [questionDialog, setQuestionDialog] = useState<{ open: boolean; initial?: TheoryQuestion }>({ open: false });
  const [categoryOpen, setCategoryOpen] = useState(false);
  const categories = useQuery({ queryKey: ["theory-categories"], queryFn: () => practiceTestService.categories() });

  return (
    <div>
      <PageHeader title="Practice Tests"
        subtitle="Internal theory practice by FirstGear Driving School."
        action={isStaff ? (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setTestDialog({ open: true })}><Plus className="h-4 w-4" /> New test</Button>
            <Button variant="secondary" onClick={() => setQuestionDialog({ open: true })}><Plus className="h-4 w-4" /> New question</Button>
            <Button variant="secondary" onClick={() => setCategoryOpen(true)}><Plus className="h-4 w-4" /> New category</Button>
          </div>
        ) : undefined} />
      <InternalPracticeNote className="mb-6" />
      {isStaff ? (
        <div className="mb-6 flex gap-1 overflow-x-auto border-b border-slate-200" role="tablist" aria-label="Practice test management">
          {([["tests", "Tests"], ["questions", "Question bank"], ["categories", "Categories"]] as const).map(([value, label]) => (
            <button key={value} type="button" role="tab" aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={cn("whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium transition",
                tab === value ? "border-amber-500 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800")}>
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {tab === "tests" || !isStaff ? (
        <TestList isStaff={isStaff} onEdit={(t) => setTestDialog({ open: true, initial: t })} />
      ) : null}
      {isStaff && tab === "questions" ? (
        <QuestionBank onEdit={(q) => setQuestionDialog({ open: true, initial: q })} />
      ) : null}
      {isStaff && tab === "categories" ? (
        <SectionCard title="Theory categories">
          {categories.isLoading || categories.isError ? (
            <QueryPlaceholder isLoading={categories.isLoading} isError={categories.isError}
              error={categories.error} onRetry={() => categories.refetch()} />
          ) : (categories.data ?? []).length === 0 ? (
            <EmptyState title="No categories yet" message="Create categories such as Traffic Signs, Traffic Rules and Driving Knowledge." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {(categories.data ?? []).map((category) => (
                <li key={category.id} className="flex flex-wrap items-center gap-x-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">{category.name}</p>
                    {category.description ? <p className="text-xs text-slate-500">{category.description}</p> : null}
                  </div>
                  {!category.is_active ? <StatusPill status="inactive" /> : null}
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      ) : null}

      <Dialog open={testDialog.open} title={testDialog.initial ? "Edit practice test" : "New practice test"}
        onClose={() => setTestDialog({ open: false })} wide>
        <PracticeTestForm initial={testDialog.initial} categories={categories.data ?? []}
          onDone={() => setTestDialog({ open: false })}
          onCancel={() => setTestDialog({ open: false })} />
      </Dialog>
      <Dialog open={questionDialog.open} title={questionDialog.initial ? "Edit question" : "New question"}
        onClose={() => setQuestionDialog({ open: false })} wide>
        <TheoryQuestionForm initial={questionDialog.initial} categories={categories.data ?? []}
          onDone={() => setQuestionDialog({ open: false })}
          onCancel={() => setQuestionDialog({ open: false })} />
      </Dialog>
      <Dialog open={categoryOpen} title="New theory category" onClose={() => setCategoryOpen(false)}>
        <TheoryCategoryForm onDone={() => setCategoryOpen(false)} onCancel={() => setCategoryOpen(false)} />
      </Dialog>
    </div>
  );
}
