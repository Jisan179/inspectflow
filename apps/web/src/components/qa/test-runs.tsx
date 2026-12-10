"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { ClipboardCheck } from "lucide-react";
import { Badge, Button, Card, EmptyState, Field, Loading, Modal, ProgressBar, Select, TextArea } from "@/components/ui";
import { api } from "@/lib/api";
import { useProject } from "@/lib/project-context";
import { Failed, QaFrame, QaTable, useQaAction } from "./shared";
import type { Playbook } from "./playbooks";

const results = { NOT_RUN: "Not run", PASS: "Pass", FAIL: "Fail", BLOCKED: "Blocked" } as const;
type Result = keyof typeof results;
type TestCase = { id: string; title: string; result: Result; note: string; ticketId: string | null; ticketNumber: number | null };
type Run = { id: string; name: string; buildId: string; buildName: string; total: number; pass: number; fail: number; blocked: number };
type Runs = { items: Run[]; builds: { id: string; name: string }[]; selected?: Run; cases: TestCase[] };
type Tickets = { items: { id: string; title: string; number: number }[] };

export default function TestRunsPage() {
  const { project, role } = useProject();
  const path = "/projects/" + project.id + "/test-runs";
  const [runId, setRun] = useState("");
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState("");
  const [caseId, setCase] = useState("");
  const [playbookId, setPlaybook] = useState("");
  const { pending, run } = useQaAction();
  const { data, error, mutate } = useSWR<Runs>(path + (runId ? "?run=" + runId : ""));
  const playbooks = useSWR<Playbook[]>("/projects/" + project.id + "/playbooks");
  const selectedPlaybook = playbooks.data?.find((book) => book.id === playbookId);
  useEffect(() => {
    const requestedRun = new URLSearchParams(window.location.search).get("run");
    if (requestedRun && /^[0-9a-f-]{36}$/i.test(requestedRun)) setRun(requestedRun);
  }, [project.id]);
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("playbook");
    if (requested && data?.builds.length && playbooks.data?.some((book) => book.id === requested)) {
      setPlaybook(requested);
      setCreating(true);
      const url = new URL(window.location.href);
      url.searchParams.delete("playbook");
      window.history.replaceState(null, "", url);
    }
  }, [data, playbooks.data]);
  const selected = data?.selected;
  const testCase = data?.cases.find((item) => item.id === caseId);
  const cases = data?.cases.filter((item) => !filter || item.result === filter) ?? [];

  const create = (form: FormData) => void run(async () => {
    const result = await api<{ id: string }>(path, { method: "POST", body: {
      name: form.get("name"), buildId: form.get("buildId"),
      ...(playbookId ? { playbookId } : { cases: String(form.get("cases")).split(/\r?\n/).map((s) => s.trim()).filter(Boolean) }),
    } });
    setRun(result.id); setFilter(""); setCase(""); setCreating(false);
  }, "Test run created");

  async function save(body: { result: Result; note: string; ticketId?: string | null; createTicket?: boolean }) {
    if (!testCase || !selected) return;
    await api(path + "/" + selected.id + "/cases/" + testCase.id, { method: "PATCH", body });
    await mutate();
  }

  return <QaFrame project={project} role={role} title="Test runs" subtitle="Walk through a checklist for one build, record each result and turn failures into linked tickets."
    actions={<Button variant="primary" disabled={!data?.builds.length} onClick={() => { setPlaybook(""); setCreating(true); }}>New test run</Button>}>
    {error ? <Failed error={error} retry={mutate} /> : !data ? <Loading /> : <>
      {!selected ? <EmptyState icon={<ClipboardCheck className="h-7 w-7" />} title="No test runs yet"
        text={data.builds.length ? "A test run is a checklist you walk through for one build. Failed cases can become tickets in one click." : "A test run belongs to a build. Register a build first, then come back to start one."}
        action={data.builds.length ? <>
          <Button variant="primary" onClick={() => { setPlaybook(""); setCreating(true); }}>New test run</Button>
          <Link href={"/app/projects/" + project.id + "/playbooks"} className="inline-flex items-center rounded-lg border border-line px-4 py-2 text-sm font-medium hover:bg-surface2">Start from a playbook</Link>
        </> : <Link href={"/app/projects/" + project.id + "/builds"} className="inline-flex items-center rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brandstrong">Open builds</Link>} /> : <>
        <Card className="mb-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h2 className="font-display text-xl font-bold tracking-tight">{selected.name}</h2><Link className="text-sm text-muted underline underline-offset-4 hover:text-ink" href={"/app/builds/" + selected.buildId}>{selected.buildName}</Link></div>
            <Select label="Test run" value={selected.id} onChange={(e) => { setRun(e.target.value); setCase(""); setFilter(""); }}>
              {data.items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </Select>
          </div>
          <p className="mt-4 text-sm font-semibold tabular-nums">{selected.pass + selected.fail + selected.blocked} of {selected.total} cases recorded</p>
          <div className="mt-2"><ProgressBar label="Cases recorded" value={selected.pass + selected.fail + selected.blocked} max={selected.total} tone={selected.fail ? "danger" : "ok"} /></div>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Filter cases by result">
            {([["", "All", selected.total, "neutral"], ["PASS", "Pass", selected.pass, "ok"], ["FAIL", "Fail", selected.fail, "danger"], ["BLOCKED", "Blocked", selected.blocked, "warn"], ["NOT_RUN", "Not run", selected.total - selected.pass - selected.fail - selected.blocked, "neutral"]] as const).map(([value, label, count, tone]) =>
              <button key={label} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)} className="rounded-full ring-2 ring-transparent aria-pressed:ring-ink"><Badge tone={tone}>{count} {label}</Badge></button>)}
          </div>
        </Card>
        <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <section className="overflow-hidden rounded-xl border border-line bg-surface">
            <QaTable columns={["Test case", "Result", "Ticket"]} empty={!cases.length ? "No cases with this result." : undefined}>
              {cases.map((item) => <tr key={item.id} className={item.id === caseId ? "bg-brandsoft/40" : ""}>
                <td><button type="button" className="text-left font-semibold hover:text-brand" onClick={() => setCase(item.id)}>{item.title}</button></td>
                <td><Badge tone={item.result === "PASS" ? "ok" : item.result === "FAIL" ? "danger" : item.result === "BLOCKED" ? "warn" : "neutral"}>{results[item.result]}</Badge></td>
                <td>{item.ticketId ? <Link className="id-chip whitespace-nowrap underline underline-offset-4 hover:no-underline" href={"/app/tickets/" + item.ticketId}>IF-{item.ticketNumber}</Link> : <span className="text-muted">None</span>}</td>
              </tr>)}
            </QaTable>
          </section>
          {testCase ? <CaseEditor key={testCase.id + testCase.result + testCase.ticketId} testCase={testCase} projectId={project.id} save={save} />
            : <Card><h2 className="font-semibold">Record a result</h2><p className="mt-1 text-sm text-muted">Select a test case on the left to mark it Pass, Fail or Blocked. A failed case can create a linked ticket.</p></Card>}
        </div>
      </>}
      <Modal open={creating} title="New test run" onClose={() => !pending && setCreating(false)}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); create(new FormData(e.currentTarget)); }}>
          <Field name="name" label="Run name" required minLength={2} maxLength={100} placeholder="Sprint 2 checkout QA" />
          <Select name="buildId" label="Build" required><option value="">Select a build</option>
            {data.builds.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </Select>
          <Select label="QA playbook" value={playbookId} onChange={(e) => setPlaybook(e.target.value)}>
            <option value="">Write a custom checklist</option>
            {playbooks.data?.map((book) => <option key={book.id} value={book.id}>{book.name} · {book.cases.length} cases</option>)}
          </Select>
          {selectedPlaybook ? <ol className="list-decimal space-y-1 rounded-lg bg-surface2 py-3 pl-9 pr-3 text-sm">
            {selectedPlaybook.cases.map((item, i) => <li key={i}>{item}</li>)}
          </ol> : <TextArea name="cases" label="Test cases" hint="One case per line, up to 30." required rows={5} />}
          <div className="flex justify-end gap-2"><Button type="button" disabled={pending} onClick={() => setCreating(false)}>Cancel</Button>
            <Button type="submit" variant="primary" loading={pending}>Create test run</Button></div>
        </form>
      </Modal>
    </>}
  </QaFrame>;
}

function CaseEditor({ testCase, projectId, save }: {
  testCase: TestCase; projectId: string;
  save: (body: { result: Result; note: string; ticketId?: string | null; createTicket?: boolean }) => Promise<void>;
}) {
  const [result, setResult] = useState(testCase.result);
  const [note, setNote] = useState(testCase.note);
  const [ticket, setTicket] = useState<string | undefined>(undefined);
  const { pending, run } = useQaAction();
  const { data } = useSWR<Tickets>(result === "FAIL" ? "/projects/" + projectId + "/tickets?limit=50" : null);
  const linked = ticket ?? testCase.ticketId ?? "";
  const submit = (createTicket = false) => void run(() => save({
    result, note, ...(ticket !== undefined && !createTicket ? { ticketId: ticket || null } : {}), createTicket,
  }), createTicket ? "Failed case saved and ticket linked" : "Test result saved");
  return <Card>
    <h2 className="font-semibold">{testCase.title}</h2>
    <div className="mt-3 space-y-3">
      <Select label="Result" value={result} onChange={(e) => setResult(e.target.value as Result)}>
        {Object.entries(results).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </Select>
      <TextArea label="Tester notes" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={2000} />
      {result === "FAIL" && <Select label="Link existing ticket" value={linked} onChange={(e) => setTicket(e.target.value)}>
        <option value="">No ticket selected</option>
        {testCase.ticketId && !data?.items.some((t) => t.id === testCase.ticketId) && <option value={testCase.ticketId}>IF-{testCase.ticketNumber}</option>}
        {data?.items.map((t) => <option key={t.id} value={t.id}>IF-{t.number} · {t.title}</option>)}
      </Select>}
      <div className="flex flex-wrap gap-2"><Button variant="primary" loading={pending} onClick={() => submit()}>Save result</Button>
        {result === "FAIL" && !linked && !testCase.ticketId && <Button disabled={pending} onClick={() => submit(true)}>Create ticket</Button>}</div>
    </div>
  </Card>;
}
