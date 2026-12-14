"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowRight, Globe2, Layers3, ShieldCheck } from "lucide-react";
import { DEMO_PASSWORD, SEED_USERS } from "@signalboard/core";
import { useApp } from "@/components/AppContext";
import { TopBar } from "@/components/TopBar";
import { Avatar, Field, inputClass, primaryButton } from "@/components/ui";

const FEATURE_ICONS = [ShieldCheck, Globe2, Layers3];

export default function HomePage() {
  const { d, t, ready, session, backend, refreshSession, errorText } = useApp();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isLocal = backend.kind === "local";

  useEffect(() => {
    if (ready && session?.organizations[0]) router.replace(`/app/?org=${session.organizations[0].slug}`);
  }, [ready, session, router]);

  async function signIn(e?: React.FormEvent, account?: { email: string; password: string }) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await backend.signIn(account?.email ?? email, account?.password ?? password);
      const s = await refreshSession();
      router.push(`/app/?org=${s?.organizations[0]?.slug ?? ""}`);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <>
      <TopBar showUser={false} />
      <main className="mx-auto grid max-w-6xl gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-20">
        <section className="flex flex-col justify-center">
          <p className="mb-3 text-sm font-medium text-brand-600 dark:text-brand-400">{d.app.tagline}</p>
          <h1 className="text-4xl font-semibold tracking-tight text-balance sm:text-5xl">{d.landing.title}</h1>
          <p className="mt-5 max-w-xl text-lg text-slate-600 dark:text-slate-300">{d.landing.lead}</p>
          <ul className="mt-10 space-y-5">
            {d.landing.features.map(([title, text], i) => {
              const Icon = FEATURE_ICONS[i];
              return (
                <li key={title} className="flex gap-4">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-600 dark:bg-brand-500/15 dark:text-brand-400">
                    <Icon className="size-5" />
                  </span>
                  <div>
                    <p className="font-medium">{title}</p>
                    <p className="text-sm text-slate-600 dark:text-slate-400">{text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section className="card self-center p-6 sm:p-8">
          <h2 className="text-xl font-semibold">{d.landing.signIn}</h2>
          <form className="mt-5 space-y-4" onSubmit={signIn} noValidate>
            <Field label={d.landing.email}>
              {(p) => <input {...p} type="email" autoComplete="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} />}
            </Field>
            <Field label={d.landing.password}>
              {(p) => (
                <input
                  {...p}
                  type="password"
                  autoComplete="current-password"
                  className={inputClass}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}
            </Field>
            {error && (
              <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-400/10 dark:text-rose-300">
                {error}
              </p>
            )}
            <button type="submit" className={`${primaryButton} w-full`} disabled={busy}>
              {d.landing.submit}
            </button>
          </form>
          <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
            {d.landing.noAccount}{" "}
            <Link href="/signup/" className="font-medium text-brand-600 hover:underline dark:text-brand-400">
              {d.landing.createAccount}
            </Link>
          </p>

          {
            <div className="mt-6 border-t border-slate-200 pt-5 dark:border-white/10">
              <p className="text-sm font-medium">{d.landing.demoAccounts}</p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {SEED_USERS.map((u) => (
                  <li key={u.key}>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => signIn(undefined, { email: u.email, password: DEMO_PASSWORD })}
                      className="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-2.5 text-left transition hover:border-brand-400 hover:bg-brand-50 dark:border-white/10 dark:hover:border-brand-400/60 dark:hover:bg-brand-500/10"
                    >
                      <Avatar name={u.name} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium">{u.name}</span>
                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                          {d.landing.accounts[u.key as keyof typeof d.landing.accounts]}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                {t(d.landing.demoPassword, { password: DEMO_PASSWORD })}
                {isLocal && ` · ${d.app.demoHint}`}
              </p>
            </div>
          }
          <Link
            href="/portal/?org=orbitly"
            className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-brand-600 hover:underline dark:text-brand-400"
          >
            {d.landing.portalLink} <ArrowRight className="size-4" />
          </Link>
        </section>
      </main>
    </>
  );
}
