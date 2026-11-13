import { describe, expect, it } from "vitest";
import { canUseLoyaltyAction, CustomerLoyaltyBody, customerLoyaltyView } from "./loyalty";

describe("Kunden-Treuekarten", () => {
  it("verlangt einen privaten Kartencode statt eines öffentlich bekannten Discord-Namens", () => {
    expect(CustomerLoyaltyBody.safeParse({ code: "a".repeat(32) }).success).toBe(true);
    expect(CustomerLoyaltyBody.safeParse({ code: "lars.klumpenberger" }).success).toBe(false);
    expect(CustomerLoyaltyBody.safeParse({ code: "a".repeat(32), action: "stamp" }).success).toBe(false);
  });
  it("gibt Kunden ausschließlich ihren Fortschritt ohne Personal- oder Kundendaten zurück", () => {
    const card = { stamps: 7, free_redeemed: 2, discord_name: "private", updated_by: "staff", view_token: "secret" };
    expect(customerLoyaltyView(card)).toEqual({ stamps: 7, freeRedeemed: 2, max: 10, rewardReady: false });
  });
  it("lässt Kunden keine Stempel vergeben oder Gratis-Döner einlösen", () => {
    expect(canUseLoyaltyAction("customer", "stamp")).toBe(false);
    expect(canUseLoyaltyAction("customer", "redeem_free")).toBe(false);
  });
  it("zeigt den Gratis-Döner erst mit zehn Stempeln als bereit an", () => {
    expect(customerLoyaltyView({ stamps: 9, free_redeemed: 0 }).rewardReady).toBe(false);
    expect(customerLoyaltyView({ stamps: 10, free_redeemed: 0 }).rewardReady).toBe(true);
  });
});