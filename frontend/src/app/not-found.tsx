
import Link from "next/link";
import { Button, Card } from "@/components/ui/primitives";
export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center px-4">
      <Card className="w-full max-w-md p-8 text-center">
        <h1 className="text-2xl font-bold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-500">The page you are looking for does not exist.</p>
        <Link href="/dashboard"><Button className="mt-5">Go to dashboard</Button></Link>
      </Card>
    </main>
  );
}
