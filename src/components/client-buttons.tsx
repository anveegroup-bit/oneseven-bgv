"use client";

import { useState } from "react";

export function PrintButton({ label = "Print / save as PDF", className = "btn-secondary w-full" }: { label?: string; className?: string }) {
  return <button type="button" className={className} onClick={() => window.print()}>{label}</button>;
}

export function CopyLink({ url, label = "Link" }: { url: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <label className="label" htmlFor="paylink">{label}</label>
      <div className="flex gap-2">
        <input id="paylink" className="input min-h-10 py-2 text-sm" readOnly value={url} onFocus={(e) => e.target.select()} />
        <button
          type="button"
          className="btn-secondary min-h-10 px-3 text-sm"
          onClick={async () => { await navigator.clipboard?.writeText(url).catch(() => undefined); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
    </div>
  );
}
