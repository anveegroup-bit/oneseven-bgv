/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

export const metadata = { title: "Welcome" };

/** First screen of the app. */
export default async function Welcome() {
  if (await getSession()) redirect("/");
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 py-12 text-center">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,rgba(31,155,180,0.22),transparent_60%)]" />
      <img src="/icons/bgv.svg" alt="" className="relative h-[110px] w-[104px] drop-shadow-[0_18px_40px_rgba(31,155,180,0.45)]" />
      <h1 className="relative mt-8 text-[clamp(30px,5vw,44px)] leading-tight">Welcome to <span className="os"><span className="o">one</span>SEVEN</span> Employee BGV</h1>
      <p className="relative mt-3 text-xl text-muted">Hire with confidence. Verify in minutes.</p>
      <div className="relative mt-10 w-full max-w-[360px] space-y-3">
        <Link href="/login/mobile" className="btn-primary w-full text-lg">Sign in with mobile</Link>
        <Link href="/login" className="btn-secondary w-full">Sign in with email</Link>
        <p className="pt-2 text-muted">New company? <Link className="link" href="/signup">Create an account</Link></p>
      </div>
      <p className="relative mt-12 max-w-[420px] text-xs text-muted-2">Checks run only with the candidate&apos;s consent, using authorised sources, in line with India&apos;s data protection law.</p>
    </main>
  );
}
