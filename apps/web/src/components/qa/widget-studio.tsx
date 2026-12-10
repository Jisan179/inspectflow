"use client";

import { useState } from "react";
import useSWR from "swr";
import Link from "next/link";
import { Copy } from "lucide-react";
import { Badge, Button, Card, Field, Loading, Select, useToast } from "@/components/ui";
import { API_URL, WEB_URL, api } from "@/lib/api";
import { useProject } from "@/lib/project-context";
import { Failed, QaFrame, useQaAction } from "./shared";

type Settings = { label: string; color: string; position: "left" | "right"; requireExpected: boolean; requireSteps: boolean };

export default function WidgetStudioPage() {
  const { project, role } = useProject();
  const path = "/projects/" + project.id + "/widget-studio";
  const { data, error, mutate } = useSWR<Settings>(path);
  const [draft, setDraft] = useState<Partial<Settings>>({});
  const [mobile, setMobile] = useState(false);
  const [previewForm, showPreviewForm] = useState(true);
  const { pending, run } = useQaAction();
  const toast = useToast();
  const snippet = `<script src="${WEB_URL}/inspectflow-widget.js"\n        data-key="YOUR_WIDGET_KEY"\n        data-api="${API_URL}" defer></script>`;
  const settings = data ? { ...data, ...draft } : null;
  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => setDraft((previous) => ({ ...previous, [key]: value }));
  const dirty = !!data && settings && Object.keys(draft).some((key) => settings[key as keyof Settings] !== data[key as keyof Settings]);

  function publish() {
    if (!settings) return;
    void run(async () => {
      const saved = await api<Settings>(path, { method: "PATCH", body: settings });
      await mutate(saved, false);
      setDraft({});
    }, "Widget settings published");
  }

  return <QaFrame project={project} role={role} title="Widget studio" subtitle="Choose how the Report issue button looks and which details testers must give. The preview updates as you type."
    actions={<div className="flex gap-2"><Button disabled={!dirty || pending} onClick={() => setDraft({})}>Discard</Button>
      <Button variant="primary" loading={pending} disabled={!dirty || !settings?.label.trim()} onClick={publish}>Publish changes</Button></div>}>
    {error ? <Failed error={error} retry={mutate} /> : !settings ? <Loading /> : <div className="grid gap-4 xl:grid-cols-2">
      <Card className="min-w-0">
        <h2 className="mb-3 font-semibold">Button appearance</h2>
        <div className="space-y-3">
          <Field label="Button label" maxLength={42} value={settings.label} onChange={(e) => update("label", e.target.value)} />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Button color" type="color" value={settings.color} onChange={(e) => update("color", e.target.value)} />
            <Select label="Position" value={settings.position} onChange={(e) => update("position", e.target.value === "left" ? "left" : "right")}>
              <option value="right">Bottom right</option><option value="left">Bottom left</option>
            </Select>
          </div>
        </div>
        <h2 className="mt-6 border-t border-line pt-4 font-semibold">Report form</h2>
        <p className="mt-1 text-sm text-muted">Description and severity are required for every report.</p>
        <label className="mt-3 flex items-center justify-between gap-2 border-b border-line py-2 text-sm">
          Expected behaviour required <input type="checkbox" checked={settings.requireExpected} onChange={(e) => update("requireExpected", e.target.checked)} />
        </label>
        <label className="flex items-center justify-between gap-2 py-2 text-sm">
          Steps to reproduce required <input type="checkbox" checked={settings.requireSteps} onChange={(e) => update("requireSteps", e.target.checked)} />
        </label>
        {dirty && <div className="mt-3"><Badge tone="warn">Unpublished changes</Badge></div>}
      </Card>
      <Card className="min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-semibold">Live preview</h2>
          <div className="flex gap-1"><Button size="sm" aria-pressed={!mobile} onClick={() => setMobile(false)}>Desktop</Button><Button size="sm" aria-pressed={mobile} onClick={() => setMobile(true)}>Mobile</Button></div></div>
        <div className={"relative mx-auto mt-3 h-[420px] overflow-hidden rounded-lg border border-line bg-bg " + (mobile ? "max-w-72" : "")}>
          <div className="border-b border-line bg-surface2 px-3 py-2 text-xs text-muted">{project.name} · Staging</div>
          <div className="p-4" aria-hidden>
            <div className="mb-3 flex items-center justify-between"><div className="h-3 w-28 rounded bg-ink/70" /><div className="flex gap-2"><div className="h-2 w-10 rounded bg-line" /><div className="h-2 w-10 rounded bg-line" /></div></div>
            <div className="mb-3 h-16 rounded-lg bg-surface2" />
            <div className={"grid gap-2 " + (mobile ? "grid-cols-2" : "grid-cols-3")}>{[0, 1, 2].map((i) => <div key={i} className="rounded-lg border border-line p-2"><div className="h-14 rounded bg-surface2" /><div className="mt-2 h-2 w-3/4 rounded bg-line" /><div className="mt-1.5 h-2 w-1/3 rounded bg-line" /></div>)}</div>
          </div>
          <div className={"absolute bottom-3 grid gap-2 " + (settings.position === "left" ? "left-3 justify-items-start" : "right-3 justify-items-end")}>
            {previewForm && <div className="w-56 rounded-lg border border-line bg-surface p-3 shadow-sm">
              <div className="flex items-center justify-between"><h3 className="text-sm font-semibold">Report an issue</h3><button aria-label="Close report form preview" type="button" onClick={() => showPreviewForm(false)}>×</button></div>
              <ul className="mt-2 space-y-1 text-xs text-muted">
                <li className="rounded border border-line p-2">Problem description *</li><li className="rounded border border-line p-2">Severity *</li>
                <li className="rounded border border-line p-2">Expected behaviour{settings.requireExpected && " *"}</li>
                <li className="rounded border border-line p-2">Steps to reproduce{settings.requireSteps && " *"}</li>
              </ul>
            </div>}
            <button type="button" className="rounded-full px-4 py-2 text-sm font-semibold shadow"
              style={{ backgroundColor: settings.color, color: previewInk(settings.color) }} onClick={() => showPreviewForm(!previewForm)}>{settings.label || "Report issue"}</button>
          </div>
        </div>
      </Card>
      <Card className="min-w-0 xl:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Install on your staging site</h2>
          <Link href={"/app/projects/" + project.id + "/settings"} className="text-sm font-semibold underline underline-offset-4 hover:no-underline">Widget key and allowed origins</Link>
        </div>
        <p className="mt-1 text-sm text-muted">Paste this tag before the closing body tag. Published changes apply to every page that loads the widget. Replace the key with the one from project settings.</p>
        <div className="relative mt-3">
          <pre className="overflow-x-auto rounded-lg bg-[#10151f] p-3 pr-12 text-xs leading-relaxed text-slate-100">{snippet}</pre>
          <button type="button" onClick={() => { void navigator.clipboard?.writeText(snippet); toast("Embed code copied"); }} aria-label="Copy embed code" className="absolute right-2 top-2 rounded-md bg-white/10 p-1.5 text-white hover:bg-white/20"><Copy className="h-4 w-4" aria-hidden="true" /></button>
        </div>
      </Card>
    </div>}
  </QaFrame>;
}

function previewInk(color: string) {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16) / 255)
    .map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return r * .2126 + g * .7152 + b * .0722 > .179 ? "#141a27" : "#ffffff";
}
