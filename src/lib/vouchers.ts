import { z } from "zod";

const token = z.string().regex(/^[a-f0-9]{64}$/);
export const VoucherCode = z.string().trim().toUpperCase().regex(/^HDK-[A-F0-9]{8}-[A-F0-9]{8}$/);
const expires = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v => {
  const d = new Date(v + "T00:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === v;
}).nullable();
export const VoucherBody = z.discriminatedUnion("action", [
  z.object({ action: z.literal("list"), token }),
  z.object({ action: z.literal("create"), token, amountCents: z.number().int().min(1).max(1000000), note: z.string().trim().max(120).default(""), expiresOn: expires }),
  z.object({ action: z.literal("check"), token, code: VoucherCode }),
  z.object({ action: z.literal("redeem"), token, code: VoucherCode }),
  z.object({ action: z.literal("cancel"), token, id: z.string().uuid() }),
]);
export function canUseVoucherAction(role: string, action: string) {
  if (role === "admin") return true;
  return role === "staff" && (action === "check" || action === "redeem");
}
export function validStaffSession(createdAt: string, now = Date.now()) {
  const age = now - new Date(createdAt).getTime();
  return Number.isFinite(age) && age >= 0 && age < 14 * 864e5;
}
export function voucherToday(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
export function voucherAvailable(v: { status: string; expires_on: string | null }, today: string) {
  return v.status === "active" && (!v.expires_on || v.expires_on >= today);
}
export function newVoucherCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
  return `HDK-${hex.slice(0, 8)}-${hex.slice(8)}`;
}