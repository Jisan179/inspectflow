"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { GitPullRequestArrow, Plus } from "lucide-react";
import { Badge, Button, Card, EmptyState, Field, Loading, Modal, Notice, Select } from "@/components/ui";
import { api } from "@/lib/api";
import { useProject } from "@/lib/project-context";
import { PRIORITY_LABEL, SEVERITY_LABEL, type TicketPriority } from "@/lib/types";
import { Failed, QaFrame, QaTable, useQaAction } from "./shared";

const sources = { ANY: "Any source", WIDGET: "Staging widget", DASHBOARD: "Dashboard", TEST_RUN: "Test run", SITE_CHECK: "Site check" };
type Rule = { id: string; name: string; source: keyof typeof sources; severity: "ANY" | keyof typeof SEVERITY_LABEL;
  assigneeId: string | null; assigneeName: string | null; priority: TicketPriority | null; enabled: boolean; matches: number };
type Rules = { rules: Rule[]; assignees: { id: string; name: string }[] };
const defaults = { name: "", source: "ANY", severity: "ANY", assigneeId: null, priority: null, enabled: true } as const;
const STARTER_RULES = [
  { name: "Urgent for blocker reports", source: "ANY", severity: "BLOCKER", assigneeId: null, priority: "URGENT", enabled: true },
  { name: "High priority for high severity", source: "ANY", severity: "HIGH", assigneeId: null, priority: "HIGH", enabled: true },
];

export default function RoutingRulesPage() {
  const { project, role } = useProject();
  const canEdit = role === "LEAD";
  const path = "/projects/" + project.id + "/routing-rules";
  const { data, error, mutate } = useSWR<Rules>(path);
  const { pending, run } = useQaAction();
  const [editor, edit] = useState<Rule | "new" | null>(null);
  const [removing, setRemoving] = useState<Rule | null>(null);
  const current = editor && editor !== "new" ? editor : null;
  const draft = current ?? defaults;

  function save(form: FormData) {
    const value = {
      name: form.get("name"), source: form.get("source"), severity: form.get("severity"),
      assigneeId: form.get("assigneeId") || null, priority: form.get("priority") || null,
      enabled: form.get("enabled") === "on",
    };
    void run(async () => {
      await api(path + (current ? "/" + current.id : ""), { method: current ? "PATCH" : "POST", body: value });
      edit(null);
      await mutate();
    }, "Routing rule saved");
  }

  return <QaFrame project={project} role={role} title="Routing rules" subtitle="Assign and prioritize new reports automatically, based on where they came from and how severe they are."
    notice={!canEdit ? <Notice tone="permission" title="Read only">Only the Project Lead can add or change routing rules. You can see how new reports are routed.</Notice> : undefined}
    actions={canEdit ? <Button variant="primary" onClick={() => edit("new")}><Plus className="h-4 w-4" aria-hidden="true" /> New rule</Button> : undefined}>
    <Card className="mb-4">
      <h2 className="font-semibold">How rules are applied</h2>
      <p className="mt-1 text-sm text-muted">InspectFlow applies the first enabled match when a ticket is created. An exact source and severity match comes first, then source-only, severity-only, and finally the fallback rule.</p>
      <Link href={"/app/projects/" + project.id + "/tickets"} className="mt-2 inline-block text-sm font-semibold underline underline-offset-4 hover:no-underline">View routed tickets</Link>
    </Card>
    {error ? <Failed error={error} retry={mutate} /> : !data ? <Loading /> : <>
      {!data.rules.length ? <EmptyState icon={<GitPullRequestArrow className="h-7 w-7" />} title="No routing rules yet"
        text={canEdit ? "Without rules, every new report lands unassigned at normal priority. Add two sensible defaults, or write your own." : "Every new report lands unassigned at normal priority until the Project Lead adds a rule."}
        action={canEdit ? <>
          <Button variant="primary" loading={pending} onClick={() => void run(async () => {
            for (const rule of STARTER_RULES) await api(path, { method: "POST", body: rule });
            await mutate();
          }, "Starter rules added")}>Add starter rules</Button>
          <Button onClick={() => edit("new")}>Write my own</Button>
        </> : undefined} /> :
        <div className="overflow-hidden rounded-xl border border-line bg-surface">
          <QaTable columns={["Rule", "Matches", "Assignment", "Priority", "Applied", "Actions"]}>
            {data.rules.map((rule) => <tr key={rule.id}>
              <td><div className="font-semibold">{rule.name}</div><Badge tone={rule.enabled ? "ok" : "neutral"}>{rule.enabled ? "Enabled" : "Disabled"}</Badge></td>
              <td><span>{sources[rule.source]}</span><span className="block text-xs text-muted">{rule.severity === "ANY" ? "Any severity" : SEVERITY_LABEL[rule.severity]}</span></td>
              <td>{rule.assigneeName ?? (rule.assigneeId ? "Assignee unavailable" : "No assignment")}</td>
              <td>{rule.priority ? PRIORITY_LABEL[rule.priority] : "Unchanged"}</td>
              <td>{rule.matches}</td>
              <td>{canEdit && <div className="flex gap-1"><Button size="sm" onClick={() => edit(rule)}>Edit</Button><Button size="sm" variant="ghost" onClick={() => setRemoving(rule)}>Delete</Button></div>}</td>
            </tr>)}
          </QaTable>
        </div>}
      <Modal open={editor !== null} title={current ? "Edit routing rule" : "New routing rule"} onClose={() => !pending && edit(null)}>
        <form key={current?.id ?? "new"} className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
          <Field label="Rule name" name="name" minLength={2} maxLength={100} required defaultValue={draft.name} placeholder="Assign critical widget reports" />
          <div className="grid grid-cols-2 gap-3">
            <Select name="source" label="Report source" defaultValue={draft.source}>{Object.entries(sources).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</Select>
            <Select name="severity" label="Severity" defaultValue={draft.severity}><option value="ANY">Any severity</option>
              {Object.entries(SEVERITY_LABEL).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</Select>
          </div>
          <Select label="Assign to" name="assigneeId" defaultValue={data.assignees.some((user) => user.id === draft.assigneeId) ? draft.assigneeId ?? "" : ""}>
            <option value="">No assignment</option>{data.assignees.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
          </Select>
          <Select label="Set priority" name="priority" defaultValue={draft.priority ?? ""}><option value="">Leave unchanged</option>
            {Object.entries(PRIORITY_LABEL).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
          <label className="flex items-center gap-2 text-sm"><input name="enabled" type="checkbox" defaultChecked={draft.enabled} /> Enable this rule</label>
          <div className="flex justify-end gap-2"><Button type="button" onClick={() => edit(null)} disabled={pending}>Cancel</Button>
            <Button type="submit" variant="primary" loading={pending}>Save rule</Button></div>
        </form>
      </Modal>
      <Modal open={removing !== null} title="Delete routing rule" onClose={() => !pending && setRemoving(null)}>
        <p className="mb-3 text-sm text-muted">New reports will stop using {removing?.name}.</p>
        <div className="flex justify-end gap-2"><Button onClick={() => setRemoving(null)} disabled={pending}>Cancel</Button>
          <Button variant="danger" loading={pending} onClick={() => removing && void run(async () => {
            await api(path + "/" + removing.id, { method: "DELETE" }); setRemoving(null); await mutate();
          }, "Routing rule deleted")}>Delete rule</Button></div>
      </Modal>
    </>}
  </QaFrame>;
}
