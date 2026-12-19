
"use client";
import React, { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { useAuthStore } from "@/stores/auth";
import { authService } from "@/services";
import { Sidebar } from "./sidebar";
import { Skeleton } from "@/components/ui/primitives";

/** Route guard + responsive sidebar shell for all authenticated pages. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const { token, user, hydrated, logout } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    if (hydrated && !token) router.replace("/login");
  }, [hydrated, token, router]);

  if (!hydrated || !token) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-8" role="status" aria-label="Loading">
        <Skeleton className="h-8 w-48" /><Skeleton className="h-40 w-full" /><Skeleton className="h-40 w-full" />
      </div>
    );
  }
  const handleLogout = async () => { await authService.logout(); logout(); router.replace("/login"); };
  const title = pathname?.split("/")[1] ?? "";
  return (
    <div className="min-h-screen">
      <Sidebar user={user} open={navOpen} onClose={() => setNavOpen(false)} onLogout={handleLogout} />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <button onClick={() => setNavOpen(true)} aria-label="Open navigation" className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"><Menu className="h-5 w-5" /></button>
          <span className="font-semibold capitalize text-slate-800">{title || "FastDrive"}</span>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
      </div>
    </div>
  );
}
