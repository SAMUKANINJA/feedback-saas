"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { validateSignup, type FieldError } from "@signalboard/core";
import { BackendError } from "@/lib/backend";
import { useApp } from "@/components/AppContext";
import { TopBar } from "@/components/TopBar";
import { Field, inputClass, primaryButton } from "@/components/ui";

type Form = { name: string; email: string; password: string; organizationName: string };

export default function SignupPage() {
  const { d, backend, refreshSession, errorText } = useApp();
  const router = useRouter();
  const [form, setForm] = useState<Form>({ name: "", email: "", password: "", organizationName: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof Form, FieldError>>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const found = validateSignup(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      const { slug } = await backend.signUp(form);
      await refreshSession();
      router.push(`/app/?org=${slug}`);
    } catch (err) {
      if (err instanceof BackendError && err.code === "email_taken") setMessage(d.errors.email_taken);
      else if (err instanceof BackendError && Object.keys(err.fields).length) setErrors(err.fields as typeof errors);
      else setMessage(errorText(err));
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar showUser={false} />
      <main className="mx-auto max-w-md px-4 py-12 sm:py-20">
        <div className="card p-6 sm:p-8">
          <h1 className="text-xl font-semibold">{d.signup.title}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{d.signup.lead}</p>
          <form className="mt-6 space-y-4" onSubmit={submit} noValidate>
            <Field label={d.signup.name} error={errors.name}>
              {(p) => <input {...p} autoComplete="name" className={inputClass} value={form.name} onChange={set("name")} />}
            </Field>
            <Field label={d.signup.email} error={errors.email}>
              {(p) => <input {...p} type="email" autoComplete="email" className={inputClass} value={form.email} onChange={set("email")} />}
            </Field>
            <Field label={d.signup.password} error={errors.password} hint={d.signup.passwordHint}>
              {(p) => <input {...p} type="password" autoComplete="new-password" className={inputClass} value={form.password} onChange={set("password")} />}
            </Field>
            <Field label={d.signup.organization} error={errors.organizationName}>
              {(p) => <input {...p} autoComplete="organization" className={inputClass} value={form.organizationName} onChange={set("organizationName")} />}
            </Field>
            {message && (
              <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-400/10 dark:text-rose-300">
                {message}
              </p>
            )}
            <button type="submit" className={`${primaryButton} w-full`} disabled={busy}>
              {d.signup.submit}
            </button>
          </form>
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
            {d.signup.haveAccount}{" "}
            <Link href="/" className="font-medium text-brand-600 hover:underline dark:text-brand-400">
              {d.landing.signIn}
            </Link>
          </p>
        </div>
      </main>
    </>
  );
}
