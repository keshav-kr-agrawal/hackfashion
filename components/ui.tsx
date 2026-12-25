"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import type { Result } from "@/app/actions";

export function ErrorNote({ children }: { children?: React.ReactNode }) {
  return <div role="alert">{children ? <p className="rounded-md bg-rust/10 px-3 py-2 text-rust">{children}</p> : null}</div>;
}

export function Submit({ children, busy, className = "btn btn-main" }: { children: React.ReactNode; busy: string; className?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} disabled={pending}>{pending ? busy : children}</button>;
}

/** A form that shows what the server said about it. */
export function ActionForm({ action, children, className }: {
  action: (prev: Result, f: FormData) => Promise<Result>; children: React.ReactNode; className?: string;
}) {
  const [state, run] = useActionState(action, {});
  const values = useRef<FormData | null>(null);
  const form = useRef<HTMLFormElement>(null);
  // React clears the form after an action. If it failed, put back what was typed.
  useEffect(() => {
    if (!state.error || !values.current || !form.current) return;
    const seen: Record<string, number> = {};
    for (const el of Array.from(form.current.elements)) {
      if (!(el instanceof HTMLInputElement) || !el.name || el.type === "file" || el.type === "checkbox") continue;
      const i = (seen[el.name] = (seen[el.name] ?? -1) + 1);
      const v = values.current.getAll(el.name)[i];
      if (typeof v === "string") el.value = v;
    }
  }, [state]);
  return (
    <form ref={form} className={className} action={(f) => { values.current = f; run(f); }}>
      {children}
      <ErrorNote>{state.error}</ErrorNote>
    </form>
  );
}

/** Runs a server action from a click and keeps its error next to the button. */
export function useRun() {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string>();
  const run = (fn: () => Promise<Result>, after?: () => void) =>
    start(async () => {
      setError(undefined);
      const r = await fn().catch((): Result => ({ error: "Couldn't reach the server. Check your connection and try again." }));
      if (r.error) setError(r.error);
      else after?.();
    });
  return { pending, error, run, clear: () => setError(undefined) };
}

export function ActionButton({ action, children, confirm, className = "btn" }: {
  action: () => Promise<Result>; children: React.ReactNode; confirm?: string; className?: string;
}) {
  const { pending, error, run } = useRun();
  return (
    <>
      <button className={className} disabled={pending} onClick={() => (!confirm || window.confirm(confirm)) && run(action)}>{children}</button>
      {error && <ErrorNote>{error}</ErrorNote>}
    </>
  );
}

export function CopyButton({ text, children, className = "btn" }: { text: string; children: React.ReactNode; className?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  return (
    <button
      className={className}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setState("copied");
        } catch {
          setState("failed");
          window.prompt("Copy this:", text);
        }
        setTimeout(() => setState("idle"), 2000);
      }}
    >
      <span aria-live="polite">{state === "copied" ? "Copied" : children}</span>
    </button>
  );
}

export function PrintButton() {
  return <button className="btn btn-main" onClick={() => window.print()}>Print or save as PDF</button>;
}
