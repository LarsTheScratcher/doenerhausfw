import { z } from "zod";

const token = z.string().regex(/^[a-f0-9]{64}$/);
export const DiscordName = z.string().trim().min(2).max(40).regex(/^[\p{L}\p{N}._\- ]+$/u, "Ungültiger Discord-Name.");
export const LOYALTY_MAX = 10;
export const CustomerLoyaltyBody = z.object({ code: z.string().trim().toLowerCase().regex(/^[a-f0-9]{32}$/) }).strict();
export function customerLoyaltyView(card: { stamps: number; free_redeemed: number }) {
  return { stamps: card.stamps, freeRedeemed: card.free_redeemed, max: LOYALTY_MAX, rewardReady: card.stamps === LOYALTY_MAX };
}
export const LoyaltyBody = z.discriminatedUnion("action", [
  z.object({ action: z.literal("get"), token, name: DiscordName }),
  z.object({ action: z.literal("stamp"), token, name: DiscordName }),
  z.object({ action: z.literal("redeem_free"), token, name: DiscordName }),
  z.object({ action: z.literal("list"), token }),
  z.object({ action: z.literal("delete"), token, id: z.string().uuid() }),
]);
export function canUseLoyaltyAction(role: string, action: string) {
  if (role === "admin") return true;
  return role === "staff" && (action === "get" || action === "stamp" || action === "redeem_free");
}
