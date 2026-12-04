import { requireSession } from "@/lib/auth";
import { db } from "@/lib/db";
import { dateTime } from "@/lib/format";
import { PageHeader } from "@/components/ui";

export const metadata = { title: "Activity log" };

export default async function ActivityLog() {
  const s = await requireSession({ roles: ["OWNER", "ADMIN"] });
  const logs = await db.auditLog.findMany({ where: { organizationId: s.org.id }, orderBy: { createdAt: "desc" }, take: 200 });
  const users = await db.user.findMany({ where: { id: { in: [...new Set(logs.map((l) => l.userId).filter(Boolean) as string[])] } }, select: { id: true, name: true } });
  const who = (id: string | null) => users.find((u) => u.id === id)?.name ?? "System";
  return (
    <>
      <PageHeader title="Activity log" subtitle="The latest 200 changes made in your organisation." />
      <div className="card relative overflow-x-auto">
        <table className="w-full min-w-[560px]">
          <thead className="border-b border-line bg-soft"><tr><th className="th">When</th><th className="th">Who</th><th className="th">Action</th><th className="th">Record</th></tr></thead>
          <tbody className="divide-y divide-line">
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="td whitespace-nowrap">{dateTime(l.createdAt)}</td>
                <td className="td">{who(l.userId)}</td>
                <td className="td font-mono text-xs">{l.action}</td>
                <td className="td text-xs text-muted">{l.entity}{l.entityId ? ` · ${l.entityId.slice(-8)}` : ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
