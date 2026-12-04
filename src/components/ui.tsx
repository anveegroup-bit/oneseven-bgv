/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { appIcon } from "@/lib/apps";

/** Full oneSEVEN Technologies logo (white), as in the website header. */
export function Logo({ className = "h-9" }: { className?: string }) {
  return <img src="/brand/logo-white.png" alt="oneSEVEN Technologies" className={`block w-auto ${className}`} />;
}

/** oneSEVEN set in text, with the website's lighter, larger "one". */
export function OS() {
  return <span className="os"><span className="o">one</span>SEVEN</span>;
}

/** App lockup from the website: icon + oneSEVEN wordmark + app name. */
export function AppLockup({ appKey, name, size = "md" }: { appKey: string; name: string; size?: "sm" | "md" | "lg" }) {
  const s = {
    sm: { ic: "h-[34px] w-[32px]", word: "h-[13px]", name: "text-[16px]" },
    md: { ic: "h-[58px] w-[55px]", word: "h-[19px]", name: "text-[21px]" },
    lg: { ic: "h-[74px] w-[70px]", word: "h-[24px]", name: "text-[26px]" },
  }[size];
  return (
    <span className="flex items-center gap-3 text-ink">
      <img src={appIcon(appKey)} alt="" className={`${s.ic} flex-none drop-shadow-[0_8px_14px_rgba(0,0,0,0.45)]`} />
      <span className="flex min-w-0 flex-col gap-1">
        <img src="/brand/word-white.png" alt="oneSEVEN" className={`${s.word} w-auto self-start`} />
        <span className={`${s.name} leading-tight font-light whitespace-nowrap`}>{name}</span>
      </span>
    </span>
  );
}

export function PageHeader({
  title, subtitle, actions, crumbs, eyebrow,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  crumbs?: { href: string; label: string }[];
  eyebrow?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div>
        {crumbs && (
          <nav aria-label="Breadcrumb" className="mb-2 text-sm text-muted">
            {crumbs.map((c) => (
              <span key={c.href}>
                <Link className="hover:text-ink" href={c.href}>{c.label}</Link>
                <span aria-hidden="true" className="px-1.5 text-muted-2">/</span>
              </span>
            ))}
          </nav>
        )}
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <h1 className="text-[clamp(28px,3.2vw,40px)] leading-[1.15] tracking-[-0.3px] text-ink">{title}</h1>
        {subtitle && <p className="mt-2 text-[17px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="card p-[22px]">
      <p className="text-[15px] text-muted">{label}</p>
      <p className="mt-2 text-[34px] leading-none font-light text-ink">{value}</p>
      {hint && <p className="mt-2 text-sm text-muted-2">{hint}</p>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="card flex flex-col items-center gap-2 px-6 py-14 text-center">
      <p className="text-lg text-ink">{title}</p>
      {children && <div className="text-[15px] text-muted">{children}</div>}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return <p role="alert" className="rounded-[10px] border border-bad/30 bg-bad/10 px-3.5 py-2.5 text-[15px] text-bad">{message}</p>;
}

/** Section card title row. */
export function CardTitle({ id, children, right }: { id?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="text-xl text-ink">{children}</h2>
      {right && <span className="text-sm text-muted">{right}</span>}
    </div>
  );
}
