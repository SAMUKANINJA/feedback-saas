"use client";

import Link from "next/link";
import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { MailCheck } from "lucide-react";
import { useApp } from "@/components/AppContext";
import { TopBar } from "@/components/TopBar";
import { Spinner, primaryButton } from "@/components/ui";

function Invite() {
  const { d, ready, session, backend, refreshSession, errorText } = useApp();
  const router = useRouter();
  const token = useSearchParams().get("token");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function accept() {
    if (!token) return;
    setBusy(true);
    setError(null);
    try {
      const org = await backend.acceptInvitation(token);
      await refreshSession();
      router.push(`/app/?org=${org.slug}`);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  if (!ready) return <Spinner />;
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <div className="card p-6 text-center sm:p-8">
        <MailCheck className="mx-auto size-10 text-brand-500" />
        <h1 className="mt-4 text-xl font-semibold">{d.invite.title}</h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{d.invite.lead}</p>
        {!token ? (
          <p className="mt-6 text-sm text-rose-600 dark:text-rose-400">{d.invite.missing}</p>
        ) : !session ? (
          <>
            <p className="mt-6 text-sm">{d.invite.signInFirst}</p>
            <Link href="/" className={`${primaryButton} mt-4`}>
              {d.landing.signIn}
            </Link>
          </>
        ) : (
          <>
            <p className="mt-6 text-sm text-slate-600 dark:text-slate-400">
              {d.user.signedInAs} <strong className="text-slate-900 dark:text-white">{session.user.email}</strong>
            </p>
            <button type="button" className={`${primaryButton} mt-4 w-full`} onClick={accept} disabled={busy}>
              {d.invite.accept}
            </button>
          </>
        )}
        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700 dark:bg-rose-400/10 dark:text-rose-300">
            {error}
          </p>
        )}
      </div>
    </main>
  );
}

export default function InvitePage() {
  return (
    <>
      <TopBar />
      <Suspense fallback={<Spinner />}>
        <Invite />
      </Suspense>
    </>
  );
}
