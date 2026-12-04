import { requireSession, canAdmin } from "@/lib/auth";
import { Sidebar } from "@/components/sidebar";
import { BottomNav } from "@/components/bottom-nav";
import { demoMode } from "@/lib/mobile";
import { providerMode } from "@/lib/bgv-db";
import { logout } from "../(auth)/actions";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession({ app: "bgv" });
  const groups = [
    {
      title: "Employee BGV",
      icon: "/icons/bgv.svg",
      items: [
        { href: "/bgv", label: "Dashboard" },
        { href: "/bgv/candidates", label: "Candidates" },
        { href: "/bgv/bulk", label: "Bulk checks" },
        { href: "/bgv/checks", label: "Checks" },
        { href: "/bgv/reports", label: "Reports" },
        { href: "/bgv/integrations", label: "Integrations" },
      ],
    },
    {
      title: "Settings",
      items: [
        { href: "/settings/profile", label: "Your profile" },
        { href: "/settings/team", label: "Team" },
        ...(canAdmin(s.role) ? [{ href: "/settings/activity", label: "Activity log" }] : []),
      ],
    },
  ];
  const mode = providerMode();
  return (
    <div className="min-h-full lg:flex">
      <Sidebar groups={groups} orgName={s.org.name} userName={s.user.name} role={s.role} logoutAction={logout} />
      <main className="min-w-0 flex-1 px-4 pt-7 pb-24 sm:px-8 lg:px-10 lg:py-10">
        {demoMode() && <p className="no-print mx-auto mb-5 max-w-[1200px] rounded-[10px] border border-amber-300/30 bg-amber-400/10 px-4 py-2 text-sm text-amber-200">Demo site: check results, DigiLocker, liveness and SMS are simulated. Don&apos;t enter real candidates&apos; details.</p>}
        {mode === "manual" && <p className="no-print mx-auto mb-5 max-w-[1200px] rounded-[10px] border border-focus/30 bg-blue/15 px-4 py-2 text-sm text-ink-2">No verification partner is connected yet, so checks wait in <a className="link" href="/bgv/checks">Checks</a> for HR to verify by hand.</p>}
        <div className="mx-auto max-w-[1200px]">{children}</div>
      </main>
      <BottomNav />
    </div>
  );
}
