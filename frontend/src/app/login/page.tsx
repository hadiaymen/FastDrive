
"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Car } from "lucide-react";
import { loginSchema, type LoginValues } from "@/schemas";
import { authService } from "@/services";
import { useAuthStore } from "@/stores/auth";
import { getApiError } from "@/utils/format";
import { Button, Card, Input } from "@/components/ui/primitives";
import { FormField, FormError } from "@/components/forms/fields";

export default function LoginPage() {
  const router = useRouter();
  const { token, hydrated, setSession } = useAuthStore();
  const [serverError, setServerError] = useState<string | null>(null);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" },
  });
  useEffect(() => { if (hydrated && token) router.replace("/dashboard"); }, [hydrated, token, router]);

  const onSubmit = async (values: LoginValues) => {
    setServerError(null);
    try {
      const result = await authService.login(values.email.trim(), values.password);
      setSession(result.access_token, result.user);
      router.replace(result.user.role === "learner" && result.user.learner_id ? `/learners/${result.user.learner_id}` : result.user.role === "guardian" ? "/training" : "/dashboard");
    } catch (error) {
      const info = getApiError(error);
      setServerError(info.status === 401 ? "Invalid email or password." : info.detail);
    }
  };
  return (
    <main className="flex min-h-screen items-center justify-center bg-navy px-4 py-10">
      <Card className="w-full max-w-md p-8">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500 text-slate-900"><Car className="h-8 w-8" /></span>
          <h1 className="text-2xl font-bold text-slate-900">FastDrive</h1>
          <p className="mt-1 text-sm text-slate-500">FirstGear Driving School — staff sign in</p>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
          {serverError ? <FormError message={serverError} /> : null}
          <FormField label="Email" htmlFor="email" required error={errors.email?.message}>
            <Input id="email" type="email" autoComplete="email" placeholder="you@firstgear.local" {...register("email")} />
          </FormField>
          <FormField label="Password" htmlFor="password" required error={errors.password?.message}>
            <Input id="password" type="password" autoComplete="current-password" placeholder="Your password" {...register("password")} />
          </FormField>
          <Button type="submit" loading={isSubmitting} className="w-full py-2.5">Sign in</Button>
        </form>
      </Card>
    </main>
  );
}
