"use client";
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from "recharts";
import { EmptyState } from "@/components/ui/primitives";
import { formatDate } from "@/utils/format";
import type { LearnerProgress } from "@/types/training";
import { SectionCard } from "./shared";

type Charts = LearnerProgress["charts"];

function ChartShell({ title, testId, hasData, emptyTitle, emptyMessage, children }: {
  title: string; testId: string; hasData: boolean;
  emptyTitle: string; emptyMessage: string; children: React.ReactNode;
}) {
  return (
    <SectionCard title={title}>
      {hasData ? (
        <div data-testid={testId} className="h-64 w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 560, height: 256 }}>
            {children as React.ReactElement}
          </ResponsiveContainer>
        </div>
      ) : (
        <div data-testid={`${testId}-empty`}>
          <EmptyState title={emptyTitle} message={emptyMessage} />
        </div>
      )}
    </SectionCard>
  );
}

export function SkillTrendChart({ data }: { data: Charts["skill_trend"] }) {
  const points = (data ?? []).map((d) => ({ date: formatDate(d.date), average_rating: d.average_rating }));
  return (
    <ChartShell title="Skill rating trend" testId="skill-trend-chart" hasData={points.length > 0}
      emptyTitle="No skill assessments yet"
      emptyMessage="Once an instructor assesses skills, the average rating trend will appear here.">
      <LineChart data={points} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="date" tick={{ fontSize: 12 }} />
        <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={{ fontSize: 12 }} />
        <Tooltip formatter={(value) => [`${value} / 5`, "Average rating"]} />
        <Line type="monotone" dataKey="average_rating" name="Average rating" stroke="#d97706" strokeWidth={2} dot={{ r: 3 }} />
      </LineChart>
    </ChartShell>
  );
}

export function TheoryTrendChart({ data }: { data: Charts["theory_trend"] }) {
  const points = (data ?? []).map((d) => ({
    date: formatDate(d.date), score_percentage: d.score_percentage, test_title: d.test_title ?? "",
  }));
  return (
    <ChartShell title="Practice test score trend" testId="theory-trend-chart" hasData={points.length > 0}
      emptyTitle="No practice test attempts yet"
      emptyMessage="Internal practice test scores will appear here after the first attempt.">
      <LineChart data={points} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="date" tick={{ fontSize: 12 }} />
        <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} unit="%" />
        <Tooltip formatter={(value) => [`${value}%`, "Score"]} />
        <Line type="monotone" dataKey="score_percentage" name="Score %" stroke="#0284c7" strokeWidth={2} dot={{ r: 3 }} />
      </LineChart>
    </ChartShell>
  );
}

export function LessonActivityChart({ data }: { data: Charts["lesson_activity"] }) {
  const points = (data ?? []).map((d) => ({ month: d.month, completed: d.completed }));
  return (
    <ChartShell title="Lessons completed by month" testId="lesson-activity-chart" hasData={points.length > 0}
      emptyTitle="No completed lessons yet"
      emptyMessage="Completed lessons per month will appear here once training starts.">
      <BarChart data={points} margin={{ top: 8, right: 16, bottom: 8, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="month" tick={{ fontSize: 12 }} />
        <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
        <Tooltip formatter={(value) => [value, "Completed lessons"]} />
        <Bar dataKey="completed" name="Completed lessons" fill="#f59e0b" radius={[4, 4, 0, 0]} />
      </BarChart>
    </ChartShell>
  );
}

export function ProgressCharts({ charts }: { charts: Charts }) {
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <SkillTrendChart data={charts?.skill_trend ?? []} />
      <TheoryTrendChart data={charts?.theory_trend ?? []} />
      <LessonActivityChart data={charts?.lesson_activity ?? []} />
    </div>
  );
}
