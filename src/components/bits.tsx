
export function Avatar({ name, size = "md" }: { name: string; size?: "sm" | "md" }) {
  const i = name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <span aria-hidden="true" className={`grid flex-none place-items-center rounded-full bg-pay/20 text-ink ${size === "sm" ? "h-7 w-7 text-[12px]" : "h-9 w-9 text-[14px]"}`}>{i}</span>
  );
}

export function Notice({ kind = "ok", children }: { kind?: "ok" | "warn" | "info"; children: React.ReactNode }) {
  const c = kind === "ok" ? "border-ok/30 bg-ok/10 text-ok" : kind === "warn" ? "border-amber-300/30 bg-amber-400/10 text-amber-200" : "border-focus/30 bg-blue/15 text-ink-2";
  return <p role="status" className={`rounded-[10px] border px-4 py-3 text-[15px] ${c}`}>{children}</p>;
}

/** Key–value row used on the setup and finalize cards. */
export function KV({ k, v, strong }: { k: React.ReactNode; v: React.ReactNode; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 last:border-0">
      <dt className="text-[15px] text-muted">{k}</dt>
      <dd className={`text-right ${strong ? "text-lg text-focus" : "text-ink"}`}>{v}</dd>
    </div>
  );
}
