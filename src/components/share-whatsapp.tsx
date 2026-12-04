import { whatsappLink } from "@/lib/mobile";
import { IconWhatsApp } from "./icons";

/** Opens WhatsApp with a message ready to send (from the user's own WhatsApp). */
export function ShareWhatsApp({ phone, text, label = "Send on WhatsApp" }: { phone: string | null; text: string; label?: string }) {
  return (
    <a href={whatsappLink(phone, text)} target="_blank" rel="noopener" className="btn-secondary gap-2"><IconWhatsApp className="h-5 w-5" />{label}</a>
  );
}
