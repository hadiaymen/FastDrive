
"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell, BookOpen, CalendarClock, CalendarDays, Car, FileCheck2, FileSignature,
  GraduationCap, LayoutDashboard, LogOut, MessageSquareText, Settings, ShieldCheck,
  ClipboardList, UserCheck, Users, X,
} from "lucide-react";
import type { User } from "@/types";
import { labelize } from "@/utils/format";
import { cn } from "@/components/ui/primitives";

export interface NavItem { href: string; label: string; icon: React.ComponentType<{ className?: string }>; }
export function navItemsForUser(user: User | null): NavItem[] {
  if (!user) return [];
  if (user.role === "learner") {
    const items: NavItem[] = [];
    if (user.learner_id) items.push({ href: `/learners/${user.learner_id}`, label: "My Profile", icon: Users });
    items.push(
      { href: "/scheduling", label: "My Schedule", icon: CalendarDays },
      { href: "/training", label: "Training", icon: GraduationCap },
      { href: "/practice-tests", label: "Practice Tests", icon: ClipboardList },
      { href: "/notifications", label: "Notifications", icon: Bell },
      { href: "/enrollments", label: "My Enrollments", icon: FileSignature },
      { href: "/courses", label: "Courses", icon: BookOpen },
      { href: "/settings", label: "Settings", icon: Settings },
    );
    return items;
  }
  if (user.role === "instructor") {
    return [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/scheduling", label: "Scheduling", icon: CalendarDays },
      { href: "/training", label: "Training", icon: GraduationCap },
      { href: "/practice-tests", label: "Practice Tests", icon: ClipboardList },
      { href: "/instructors", label: "My Instructor Record", icon: UserCheck },
      { href: "/notifications", label: "Notifications", icon: Bell },
      { href: "/courses", label: "Courses", icon: BookOpen },
      { href: "/settings", label: "Settings", icon: Settings },
    ];
  }
  if (user.role === "guardian") {
    return [
      { href: "/training", label: "Training", icon: GraduationCap },
      { href: "/practice-tests", label: "Practice Tests", icon: ClipboardList },
      { href: "/guardians", label: "Guardians", icon: ShieldCheck },
      { href: "/notifications", label: "Notifications", icon: Bell },
      { href: "/courses", label: "Courses", icon: BookOpen },
      { href: "/settings", label: "Settings", icon: Settings },
    ];
  }
  return [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/enquiries", label: "Enquiries", icon: MessageSquareText },
    { href: "/learners", label: "Learners", icon: Users },
    { href: "/trials", label: "Trial Lessons", icon: CalendarClock },
    { href: "/scheduling", label: "Scheduling", icon: CalendarDays },
    { href: "/training", label: "Training", icon: GraduationCap },
    { href: "/practice-tests", label: "Practice Tests", icon: ClipboardList },
    { href: "/guardians", label: "Guardians", icon: ShieldCheck },
    { href: "/instructors", label: "Instructors", icon: UserCheck },
    { href: "/vehicles", label: "Vehicles", icon: Car },
    { href: "/notifications", label: "Notifications", icon: Bell },
    { href: "/courses", label: "Courses", icon: BookOpen },
    { href: "/enrollments", label: "Enrollments", icon: FileSignature },
    { href: "/documents", label: "Documents", icon: FileCheck2 },
    { href: "/settings", label: "Settings", icon: Settings },
  ];
}
export function Sidebar({ user, open, onClose, onLogout }: {
  user: User | null; open: boolean; onClose: () => void; onLogout: () => void;
}) {
  const pathname = usePathname();
  const items = navItemsForUser(user);
  return (
    <>
      {open ? <div className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden" onClick={onClose} aria-hidden /> : null}
      <aside aria-label="Main navigation"
        className={cn("fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-navy text-slate-200 transition-transform lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500 text-slate-900"><Car className="h-6 w-6" /></span>
          <span>
            <span className="block text-lg font-bold leading-tight text-white">FastDrive</span>
            <span className="block text-xs text-slate-400">FirstGear Driving School</span>
          </span>
          <button onClick={onClose} aria-label="Close navigation" className="ml-auto rounded-lg p-1 hover:bg-slate-800 lg:hidden"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {items.map((item) => {
            const active = pathname === item.href || (item.href !== "/dashboard" && pathname?.startsWith(item.href + "/"));
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href} onClick={onClose} aria-current={active ? "page" : undefined}
                className={cn("flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition",
                  active ? "bg-amber-500 text-slate-900" : "text-slate-300 hover:bg-slate-800 hover:text-white")}>
                <Icon className="h-5 w-5 shrink-0" />{item.label}
              </Link>
            );
          })}
        </nav>
        {user ? (
          <div className="border-t border-slate-800 px-5 py-4">
            <p className="truncate text-sm font-medium text-white">{user.full_name}</p>
            <p className="truncate text-xs text-slate-400">{user.email} · {labelize(user.role)}</p>
            <button onClick={onLogout} className="mt-3 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-slate-300 hover:bg-slate-800 hover:text-white">
              <LogOut className="h-4 w-4" /> Log out
            </button>
          </div>
        ) : null}
      </aside>
    </>
  );
}
