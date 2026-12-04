import { AppLockup, Logo } from "@/components/ui";

const CHIPS = ["Consent on WhatsApp or SMS", "Instant ID and court checks", "UAN employment history", "Bulk checks from a spreadsheet"];

function Spark() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#3CC3D9" strokeWidth="1.6" strokeLinejoin="round">
      <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
      <path d="M19 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z" />
    </svg>
  );
}

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-bg/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] items-center px-6 py-3.5">
          <Logo className="h-10" />
        </div>
      </header>
      <div className="flex-1 bg-soft">
        <div className="mx-auto grid max-w-[1200px] items-center gap-14 px-6 py-14 lg:grid-cols-2 lg:py-20">
          <section className="hidden flex-col items-start gap-5 lg:flex">
            <AppLockup appKey="bgv" name="Employee BGV" size="lg" />
            <h1 className="text-[clamp(34px,4.2vw,52px)] leading-[1.1] tracking-[-0.5px] text-balance">
              Hire with confidence. <span className="text-focus">Verify in minutes.</span>
            </h1>
            <p className="max-w-[520px] text-xl leading-relaxed text-muted">
              Instant checks for one candidate or hundreds — ID, employment, education, address and court records.
            </p>
            <ul className="mt-1 flex max-w-[560px] flex-wrap gap-2.5">
              {CHIPS.map((c) => (
                <li key={c} className="inline-flex items-center gap-2 rounded-full border border-line bg-[rgba(127,140,170,0.08)] px-3.5 py-2 text-[15px]">
                  <Spark />{c}
                </li>
              ))}
            </ul>
          </section>
          <main className="mx-auto w-full max-w-[440px] rounded-[18px] border border-line bg-card p-6 sm:p-8">
            {children}
          </main>
        </div>
      </div>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1200px] flex-wrap justify-between gap-2 px-6 py-5 text-sm text-muted-2">
          <span>© {new Date().getFullYear()} oneSEVEN Technologies · Checks run only with the candidate’s consent, using authorised sources.</span>
          <span>Kothrud, Pune, Maharashtra, India</span>
        </div>
      </footer>
    </div>
  );
}
