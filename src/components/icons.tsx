/** Line icons used across the BGV screens (stroke = currentColor). */
const P = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
type I = { className?: string };
const svg = (d: React.ReactNode) => function Icon({ className = "h-6 w-6" }: I) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" className={className} {...P}>{d}</svg>;
};
export const IconHome = svg(<><path d="M4 11 12 4l8 7" /><path d="M6 10v10h12V10" /></>);
export const IconPeople = svg(<><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0" /><path d="M16 5.2a3 3 0 0 1 0 5.6M17.5 14a5 5 0 0 1 3 5" /></>);
export const IconRun = svg(<><rect x="3" y="5.5" width="18" height="13" rx="2" /><circle cx="12" cy="12" r="2.6" /><path d="M6 9v.01M18 15v.01" /></>);
export const IconApprove = svg(<><path d="M9 4h6l1 2h3v14H5V6h3z" /><path d="m9 13 2 2 4-4" /></>);
export const IconWallet = svg(<><path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1z" /><path d="M4 7l11-3v3" /><circle cx="16" cy="13.5" r="1" /></>);
export const IconReport = svg(<><path d="M5 20V10M10 20V4M15 20v-7M20 20v-11" /></>);
export const IconCheck = svg(<path d="m5 12.5 4.5 4.5L19 7.5" />);
export const IconWhatsApp = svg(<><path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z" /><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1c-1-.5-1.5-1-2-2l1-1-1-2z" /></>);
export const IconDoc = svg(<><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M10 12h5M10 16h5" /></>);
export const IconDownload = svg(<><path d="M12 4v11" /><path d="m7 10 5 5 5-5" /><path d="M5 20h14" /></>);
export const IconBank = svg(<><path d="M3 9 12 4l9 5" /><path d="M5 9v8M9.5 9v8M14.5 9v8M19 9v8M3 20h18" /></>);
export const IconShield = svg(<><path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6z" /><path d="m9 12 2 2 4-4" /></>);
export const IconSpark = svg(<><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" /></>);
export const IconUpload = svg(<><path d="M12 16V5" /><path d="m7 10 5-5 5 5" /><path d="M5 20h14" /></>);
export const IconList = svg(<><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4 6h.01M4 12h.01M4 18h.01" /></>);
export const IconPlug = svg(<><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0z" /><path d="M12 17v4" /></>);
export const IconUserPlus = svg(<><circle cx="10" cy="8" r="3.5" /><path d="M3.5 20a6.5 6.5 0 0 1 13 0" /><path d="M19 8v6M16 11h6" /></>);
