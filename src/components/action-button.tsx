"use client";

import { useState, useTransition } from "react";
import type { ActionState } from "./action-form";

/** A button that runs a server action and shows its message ("Reminder sent…"). */
export function ActionButton({
  action, children, className = "btn-secondary", confirm,
}: { action: () => Promise<ActionState>; children: React.ReactNode; className?: string; confirm?: string }) {
  const [msg, setMsg] = useState<{ text: string; bad: boolean } | null>(null);
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex flex-col gap-1">
      <button
        type="button" className={className} disabled={pending}
        onClick={() => {
          if (confirm && !window.confirm(confirm)) return;
          start(async () => {
            const r = await action();
            setMsg(r?.error ? { text: r.error, bad: true } : r?.info ? { text: r.info, bad: false } : null);
          });
        }}
      >
        {children}
      </button>
      {msg && <span role="status" className={`text-sm ${msg.bad ? "text-bad" : "text-ok"}`}>{msg.text}</span>}
    </span>
  );
}
