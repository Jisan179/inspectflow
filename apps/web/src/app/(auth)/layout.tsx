import Link from "next/link";
import { Check } from "lucide-react";
import { Logo } from "@/components/ui";

const proof = ["Screenshot, console error and failed request on every ticket", "Merged pull requests resolve tickets on their own", "Clients approve one exact commit, with a record"];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main id="main" className="grid min-h-screen lg:grid-cols-[minmax(0,.9fr)_minmax(0,1fr)]">
      <aside className="release-surface relative hidden flex-col justify-between p-10 lg:flex xl:p-14">
        <Link href="/" aria-label="InspectFlow home" className="text-white"><Logo size={32} /></Link>
        <div>
          <p className="font-display max-w-md text-4xl font-bold leading-[1.1] tracking-tight">Every bug arrives with proof. Every release leaves with a signature.</p>
          <ul className="mt-8 space-y-3 text-slate-200">
            {proof.map((p) => <li key={p} className="flex items-start gap-3"><span className="release-accent mt-0.5 grid size-5 shrink-0 place-items-center rounded-full"><Check className="h-3 w-3" aria-hidden="true" /></span>{p}</li>)}
          </ul>
        </div>
        <div className="max-w-sm rounded-xl border border-slate-600 bg-white/5 p-4 text-sm" aria-hidden="true">
          <div className="flex items-center justify-between"><span className="id-chip text-slate-300">IF-1</span><span className="rounded-full bg-amber-300/20 px-2 py-0.5 text-xs font-medium text-amber-200">High</span></div>
          <p className="mt-1 font-semibold">Pay now button does nothing</p>
          <p className="id-chip mt-2 text-slate-300">POST /api/orders · 500 · fix/pay-button</p>
        </div>
      </aside>
      <div className="flex flex-col px-5 py-8 sm:px-10">
        <Link href="/" aria-label="InspectFlow home" className="lg:hidden"><Logo size={30} /></Link>
        <div className="mx-auto w-full max-w-md py-8 lg:my-auto">{children}</div>
      </div>
    </main>
  );
}
