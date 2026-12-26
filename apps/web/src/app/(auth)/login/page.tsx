"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Button, Field } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { prewarmApi } from "@/lib/wake";

const schema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(1, "Enter your password"),
});

// Fictional demo accounts created by the seed script (see README).
const DEMO = [
  { key: "lead", label: "Project Lead", email: "lead@inspectflow.demo", note: "Settings, members, everything" },
  { key: "dev", label: "Developer", email: "dev@inspectflow.demo", note: "Triage, fix, register builds" },
  { key: "tester", label: "Tester", email: "tester@inspectflow.demo", note: "Report and verify fixes" },
  { key: "client", label: "Client", email: "client@inspectflow.demo", note: "Review and approve builds" },
];
const DEMO_PASSWORD = "Demo@12345";
const showDemo = process.env.NEXT_PUBLIC_SHOW_DEMO !== "false";

export default function LoginPage() {
  const { user, login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState("");
  const [waking, setWaking] = useState(false);
  const autoRan = useRef(false);
  const onSlow = () => setWaking(true);

  useEffect(() => prewarmApi(), []);

  useEffect(() => {
    if (user) router.replace("/app/projects");
  }, [user, router]);

  async function signInAs(account: (typeof DEMO)[number]) {
    setFormError(""); setErrors({}); setDemoBusy(account.key);
    try {
      await login(account.email, DEMO_PASSWORD, onSlow);
      router.replace("/app/projects");
    } catch (err) {
      setFormError((err as Error).message);
      setDemoBusy("");
      setWaking(false);
    }
  }

  // /login?demo=lead signs in straight away, so a visitor reaches the demo in one click.
  useEffect(() => {
    if (!showDemo || autoRan.current) return;
    const wanted = new URLSearchParams(window.location.search).get("demo");
    const account = DEMO.find((d) => d.key === wanted);
    if (!account) return;
    autoRan.current = true;
    void signInAs(account);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    const parsed = schema.safeParse({ email, password });
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      setErrors({ email: f.email?.[0], password: f.password?.[0] });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await login(parsed.data.email, parsed.data.password, onSlow);
      router.replace("/app/projects");
    } catch (err) {
      setFormError((err as Error).message);
      setBusy(false);
      setWaking(false);
    }
  }

  const signingDemo = DEMO.find((d) => d.key === demoBusy);

  return (
    <>
      <h1 className="text-3xl font-bold">Sign in</h1>
      <p className="mt-1.5 text-sm text-muted">Pick up where you left off: your projects, tickets and builds.</p>
      <p role="status" aria-live="polite" className={signingDemo || waking ? "mt-4 rounded-lg bg-brandsoft px-3 py-2 text-sm font-medium" : "sr-only"}>
        {waking ? "The free server was asleep and is waking up. This can take a minute or two; keep this page open." : signingDemo ? `Signing you in as ${signingDemo.label}…` : ""}
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4" noValidate>
        <Field label="Email" name="email" type="email" autoComplete="username" spellCheck={false} placeholder="you@company.com" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <Field label="Password" name="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password} />
        {formError && <p className="rounded-lg bg-dangersoft px-3 py-2 text-sm text-danger" role="alert">{formError}</p>}
        <Button type="submit" variant="primary" className="w-full py-2.5" loading={busy} disabled={!!demoBusy}>Sign in</Button>
      </form>
      <p className="mt-4 text-center text-sm text-muted">
        New to InspectFlow? <Link href="/register" className="font-semibold text-ink underline underline-offset-4 hover:no-underline">Create an account</Link>
      </p>

      {showDemo && (
        <section aria-labelledby="demo-title" className="mt-8 border-t border-line pt-6">
          <h2 id="demo-title" className="font-semibold">Or explore the demo</h2>
          <p className="mt-1 text-sm text-muted">Fictional shop project. One click signs you in as that role.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {DEMO.map((d) => (
              <button key={d.key} type="button" disabled={!!demoBusy || busy} onClick={() => void signInAs(d)}
                className="rounded-xl border border-line bg-surface px-3 py-2.5 text-left transition-[border-color,transform] hover:border-ink active:translate-y-px disabled:opacity-60">
                <span className="block text-sm font-semibold">{d.label}</span>
                <span className="block text-xs text-muted">{d.note}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
