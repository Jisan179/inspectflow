"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { BookOpenCheck, Plus } from "lucide-react";
import { Badge, Button, Card, EmptyState, Field, Loading, Modal, Notice, TextArea } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDay } from "@/lib/format";
import { isEngineer, useProject } from "@/lib/project-context";
import { Failed, QaFrame, useQaAction } from "./shared";

export type Playbook = { id: string; name: string; description: string; cases: string[]; updatedAt: string };

const STARTER = {
  name: "Checkout smoke test",
  description: "Quick pass over the purchase flow before every release.",
  cases: [
    "Add an item to the cart",
    "Open the checkout page on desktop",
    "Open the checkout page on a 360 px wide phone",
    "Press Pay now with valid card details",
    "Confirm the order confirmation page appears",
    "Check the new order shows in the account history",
  ],
};

export default function PlaybooksPage() {
  const { project, role } = useProject();
  const path = "/projects/" + project.id + "/playbooks";
  const { data, error, mutate } = useSWR<Playbook[]>(path);
  const { pending, run } = useQaAction();
  const [editor, edit] = useState<Playbook | "new" | null>(null);
  const [removing, setRemoving] = useState<Playbook | null>(null);
  const current = editor && editor !== "new" ? editor : null;

  function save(form: FormData) {
    void run(async () => {
      await api(path + (current ? "/" + current.id : ""), { method: current ? "PATCH" : "POST", body: {
        name: form.get("name"), description: form.get("description"),
        cases: String(form.get("cases") ?? "").split(/\r?\n/).map((v) => v.trim()).filter(Boolean),
      } });
      edit(null);
      await mutate();
    }, "QA playbook saved");
  }

  return <QaFrame project={project} role={role} title="QA playbooks" subtitle="Reusable checklists for smoke, regression and release testing. Start a test run from any of them."
    notice={!isEngineer(role) ? <Notice tone="permission" title="View and start only">Developers and Project Leads edit playbooks. You can start a test run from any playbook here.</Notice> : undefined}
    actions={isEngineer(role) && <Button variant="primary" onClick={() => edit("new")}><Plus className="h-4 w-4" aria-hidden="true" /> New playbook</Button>}>
    {error ? <Failed error={error} retry={mutate} /> : !data ? <Loading /> : <>
      {!data.length ? <EmptyState icon={<BookOpenCheck className="h-7 w-7" />} title="No QA playbooks yet"
        text={isEngineer(role) ? "A playbook is a checklist you write once and reuse for every build. Start with a ready-made one and edit it, or write your own." : "Playbooks are reusable checklists. Ask a developer or project lead to add one, then start a test run from it."}
        action={isEngineer(role) ? <>
          <Button variant="primary" loading={pending} onClick={() => void run(async () => {
            await api(path, { method: "POST", body: STARTER });
            await mutate();
          }, "Starter playbook added")}>Add the checkout starter playbook</Button>
          <Button onClick={() => edit("new")}>Write my own</Button>
        </> : undefined} /> :
        <div className="grid gap-4 xl:grid-cols-2">{data.map((book) => <Card key={book.id}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="font-semibold">{book.name}</h2><p className="mt-1 text-xs text-muted">Updated {formatDay(book.updatedAt)}</p></div>
            <Badge tone="brand">{book.cases.length} cases</Badge>
          </div>
          {book.description && <p className="mt-3 text-sm text-muted">{book.description}</p>}
          <ol className="my-3 list-decimal space-y-1 pl-5 text-sm">{book.cases.map((testCase, i) => <li key={i}>{testCase}</li>)}</ol>
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <Link className="rounded-lg bg-brand px-3 py-1.5 text-sm font-medium text-white hover:bg-brandstrong" href={"/app/projects/" + project.id + "/test-runs?playbook=" + book.id}>Start test run</Link>
            {isEngineer(role) && <><Button size="sm" onClick={() => edit(book)}>Edit</Button><Button size="sm" variant="ghost" onClick={() => setRemoving(book)}>Delete</Button></>}
          </div>
        </Card>)}</div>}
      <Modal open={editor !== null} title={current ? "Edit QA playbook" : "New QA playbook"} onClose={() => !pending && edit(null)}>
        <form key={current?.id ?? "new"} className="space-y-3" onSubmit={(e) => { e.preventDefault(); save(new FormData(e.currentTarget)); }}>
          <Field label="Playbook name" name="name" defaultValue={current?.name} minLength={2} maxLength={100} required />
          <TextArea label="Description" name="description" defaultValue={current?.description} maxLength={500} rows={2} />
          <TextArea label="Test cases" name="cases" defaultValue={current?.cases.join("\n")} rows={6} required hint="One case per line, up to 30 cases." />
          <div className="flex justify-end gap-2"><Button type="button" disabled={pending} onClick={() => edit(null)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={pending}>Save playbook</Button></div>
        </form>
      </Modal>
      <Modal open={removing !== null} title="Delete QA playbook" onClose={() => !pending && setRemoving(null)}>
        <p className="mb-3 text-sm text-muted">Test runs already started from this checklist keep their cases and results.</p>
        <div className="flex justify-end gap-2"><Button disabled={pending} onClick={() => setRemoving(null)}>Cancel</Button>
          <Button variant="danger" loading={pending} onClick={() => removing && void run(async () => {
            await api(path + "/" + removing.id, { method: "DELETE" }); setRemoving(null); await mutate();
          }, "QA playbook deleted")}>Delete playbook</Button></div>
      </Modal>
    </>}
  </QaFrame>;
}
