"use client";

import clsx from "clsx";
import { useState } from "react";
import useSWR from "swr";
import { Trash2, UserPlus } from "lucide-react";
import { Avatar, Badge, Button, Card, ErrorState, Field, Loading, Modal, Notice, PageHeader, RoleBadge, Select, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useProject } from "@/lib/project-context";
import { ROLE_LABEL, type Role } from "@/lib/types";

interface Member {
  id: string;
  role: Role;
  user: { id: string; name: string; email: string };
}

const ROLE_INFO: Record<Role, { can: string }> = {
  LEAD: { can: "Everything: settings, members, widget key, GitHub, routing rules and deleting tickets." },
  DEVELOPER: { can: "Triage and fix tickets, register builds, link branches and pull requests, read technical evidence." },
  TESTER_CLIENT: { can: "Report issues, follow their own reports, verify or reopen fixes, review and approve builds shared with them." },
};

export default function MembersPage() {
  const { project, role } = useProject();
  const { user } = useAuth();
  const toast = useToast();
  const isLead = role === "LEAD";
  const { data, error, isLoading, mutate } = useSWR<Member[]>(`/projects/${project.id}/members`);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<Member | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);

  async function changeRole(m: Member, next: Role) {
    try {
      await api(`/projects/${project.id}/members/${m.id}`, { method: "PATCH", body: { role: next } });
      toast(`${m.user.name} is now ${ROLE_LABEL[next]}`);
      await mutate();
    } catch (e) {
      toast((e as Error).message, "error");
      await mutate();
    }
  }

  async function remove(m: Member) {
    setRemoveBusy(true);
    try {
      await api(`/projects/${project.id}/members/${m.id}`, { method: "DELETE" });
      toast(`${m.user.name} was removed`);
      setRemoving(null);
      await mutate();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally { setRemoveBusy(false); }
  }

  return (
    <>
      <PageHeader title="Members" subtitle="Everyone with access to this project, and what each role is allowed to do."
        actions={isLead && <Button variant="primary" onClick={() => setAdding(true)}><UserPlus className="h-4 w-4" aria-hidden="true" /> Add member</Button>} />
      {!isLead && <div className="mb-4"><Notice tone="permission" title="Read only">Only the Project Lead can add people, change roles or remove members. You hold the {ROLE_LABEL[role].toLowerCase()} role in this project.</Notice></div>}

      <div className="mb-5 grid gap-3 md:grid-cols-3">
        {(Object.keys(ROLE_INFO) as Role[]).map((r) => (
          <div key={r} className={clsx("rounded-xl border p-4", r === role ? "border-ink bg-brandsoft" : "border-line bg-surface")}>
            <div className="flex items-center justify-between gap-2"><h2 className="font-semibold">{ROLE_LABEL[r]}</h2>{r === role && <Badge tone="brand">Your role</Badge>}</div>
            <p className="mt-1 text-sm text-muted">{ROLE_INFO[r].can}</p>
          </div>
        ))}
      </div>

      {isLoading && <Loading label="Loading members…" />}
      {error && <ErrorState error={error} retry={() => mutate()} />}
      {data && (
        <Card className="p-0">
          <h2 className="border-b border-line px-5 py-3 font-semibold">{data.length} {data.length === 1 ? "person" : "people"}</h2>
          <ul className="divide-y divide-line">
            {data.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                <Avatar name={m.user.name} size={36} />
                <div className="min-w-0 flex-1 basis-48">
                  <p className="truncate font-medium">{m.user.name}{m.user.id === user?.id && <span className="ml-2 text-xs font-normal text-muted">(you)</span>}</p>
                  <p className="truncate text-sm text-muted">{m.user.email}</p>
                </div>
                {isLead ? (
                  <select aria-label={`Role of ${m.user.name}`} value={m.role} onChange={(e) => changeRole(m, e.target.value as Role)}
                    className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-sm text-ink hover:border-muted">
                    {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                ) : <RoleBadge value={m.role} />}
                {isLead && <Button size="sm" variant="ghost" onClick={() => setRemoving(m)} aria-label={`Remove ${m.user.name}`}><Trash2 className="h-4 w-4" aria-hidden="true" /></Button>}
              </li>
            ))}
          </ul>
        </Card>
      )}

      <AddMemberModal open={adding} onClose={() => setAdding(false)} projectId={project.id} onAdded={() => mutate()} />
      <Modal open={!!removing} title="Remove member" onClose={() => !removeBusy && setRemoving(null)}>
        <p className="text-sm">Remove <strong>{removing?.user.name}</strong> from this project? They lose access immediately. Their past reports stay.</p>
        <div className="mt-4 flex justify-end gap-2">
          <Button disabled={removeBusy} onClick={() => setRemoving(null)}>Cancel</Button>
          <Button variant="danger" loading={removeBusy} onClick={() => removing && remove(removing)}>Remove member</Button>
        </div>
      </Modal>
    </>
  );
}

function AddMemberModal({ open, onClose, projectId, onAdded }: { open: boolean; onClose: () => void; projectId: string; onAdded: () => void }) {
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("DEVELOPER");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(`/projects/${projectId}/members`, { method: "POST", body: { email, role } });
      toast("Member added");
      setEmail("");
      onAdded();
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Add a member" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email of a registered user" name="email" type="email" autoComplete="off" spellCheck={false} placeholder="teammate@company.com" value={email} onChange={(e) => setEmail(e.target.value)} required hint="They need an InspectFlow account first. Ask them to register, then add them here." />
        <Select label="Role in this project" value={role} onChange={(e) => setRole(e.target.value as Role)} hint={ROLE_INFO[role].can}>
          {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </Select>
        {error && <p className="rounded-lg bg-dangersoft px-3 py-2 text-sm text-danger" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" loading={busy}>Add member</Button>
        </div>
      </form>
    </Modal>
  );
}
