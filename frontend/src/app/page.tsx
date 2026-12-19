
"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuthStore } from "@/stores/auth";
import { Skeleton } from "@/components/ui/primitives";
export default function HomePage() {
  const { token, hydrated } = useAuthStore();
  const router = useRouter();
  useEffect(() => { if (hydrated) router.replace(token ? "/dashboard" : "/login"); }, [hydrated, token, router]);
  return <div className="mx-auto max-w-md space-y-4 p-10" role="status" aria-label="Loading"><Skeleton className="h-10 w-full" /><Skeleton className="h-32 w-full" /></div>;
}
