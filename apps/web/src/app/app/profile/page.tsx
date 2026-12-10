"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { z } from "zod";
import { ArrowRight } from "lucide-react";
import { Avatar, Button, Card, Field, PageHeader, RoleBadge, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Project } from "@/lib/types";

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password"),
  newPassword: z.string().min(8, "Use at least 8 characters").max(72),
});

export default function ProfilePage() {
  const { user, refreshUser } = useAuth();
  const toast = useToast();
  const projects = useSWR<Project[]>("/projects");
  const [name, setName] = useState(user?.name ?? "");
  const [savingName, setSavingName] = useState(false);
  const [pw, setPw] = useState({ currentPassword: "", newPassword: "" });
  const [pwErrors, setPwErrors] = useState<Record<string, string | undefined>>({});
  const [busy, setBusy] = useState(false);

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    setSavingName(true);
    try { await api("/users/me", { method: "PATCH", body: { name } }); await refreshUser(); toast("Name saved"); }
    catch (err) { toast((err as Error).message, "error"); }
    finally { setSavingName(false); }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    const parsed = passwordSchema.safeParse(pw);
    if (!parsed.success) {
      const f = parsed.error.flatten().fieldErrors;
      setPwErrors({ currentPassword: f.currentPassword?.[0], newPassword: f.newPassword?.[0] });
      return;
    }
    setPwErrors({}); setBusy(true);
    try { await api("/users/me", { method: "PATCH", body: parsed.data }); setPw({ currentPassword: "", newPassword: "" }); toast("Password changed"); }
    catch (err) { setPwErrors({ currentPassword: (err as Error).message }); }
    finally { setBusy(false); }
  }

  return (
    <>
      <PageHeader title="Your profile" subtitle="Your name, password and the roles you hold in each project." />
      <div className="grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card>
            <div className="mb-4 flex items-center gap-3">
              <Avatar name={user?.name ?? "?"} size={44} />
              <div className="min-w-0"><p className="truncate font-semibold">{user?.name}</p><p className="truncate text-sm text-muted">{user?.email}</p></div>
            </div>
            <form onSubmit={saveName} className="space-y-4">
              <Field label="Display name" name="name" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} maxLength={80} hint="Shown on tickets, comments and build decisions." />
              <Button type="submit" variant="primary" loading={savingName} disabled={!name.trim() || name.trim() === user?.name}>Save name</Button>
            </form>
          </Card>
          <Card>
            <h2 className="mb-1 font-semibold">Change password</h2>
            <p className="mb-4 text-sm text-muted">Use at least 8 characters. Other devices stay signed in until their session ends.</p>
            <form onSubmit={savePassword} className="space-y-4" noValidate>
              <Field label="Current password" name="currentPassword" type="password" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} error={pwErrors.currentPassword} />
              <Field label="New password" name="newPassword" type="password" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} error={pwErrors.newPassword} />
              <Button type="submit" variant="primary" loading={busy}>Change password</Button>
            </form>
          </Card>
        </div>
        <Card className="self-start">
          <h2 className="mb-1 font-semibold">Your roles</h2>
          <p className="mb-3 text-sm text-muted">What you can do depends on your role in each project.</p>
          {!projects.data ? <div className="skeleton h-16 rounded-lg" aria-hidden="true" /> : projects.data.length === 0 ? <p className="text-sm text-muted">You are not in any project yet.</p> : (
            <ul className="divide-y divide-line">
              {projects.data.map((p) => (
                <li key={p.id}><Link href={"/app/projects/" + p.id} className="group flex items-center justify-between gap-3 py-3">
                  <span className="min-w-0 truncate font-medium group-hover:underline">{p.name}</span>
                  <span className="flex shrink-0 items-center gap-2"><RoleBadge value={p.myRole} /><ArrowRight className="h-4 w-4 text-muted" aria-hidden="true" /></span>
                </Link></li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
