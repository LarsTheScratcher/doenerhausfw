import { describe, expect, it } from "vitest";
import { canUseVoucherAction, newVoucherCode, validStaffSession, VoucherBody, VoucherCode, voucherAvailable, voucherToday } from "./vouchers";

describe("Gutscheine", () => {
  it("erlaubt ausschließlich Admins die Erstellung und Verwaltung", () => {
    for (const action of ["create", "list", "cancel"]) {
      expect(canUseVoucherAction("staff", action)).toBe(false);
      expect(canUseVoucherAction("admin", action)).toBe(true);
    }
  });
  it("erlaubt Mitarbeitern Prüfung und Einlösung, aber keinen unbekannten Rollen", () => {
    expect(canUseVoucherAction("staff", "redeem")).toBe(true);
    expect(canUseVoucherAction("staff", "check")).toBe(true);
    expect(canUseVoucherAction("guest", "redeem")).toBe(false);
  });
  it("akzeptiert nur positive volle Cent-Beträge", () => {
    const body = { action: "create", token: "a".repeat(64), expiresOn: null };
    expect(VoucherBody.safeParse({ ...body, amountCents: 1000 }).success).toBe(true);
    expect(VoucherBody.safeParse({ ...body, amountCents: 0 }).success).toBe(false);
    expect(VoucherBody.safeParse({ ...body, amountCents: 1.5 }).success).toBe(false);
  });
  it("verhindert erneutes Einlösen eingelöster oder gesperrter Gutscheine", () => {
    expect(voucherAvailable({ status: "redeemed", expires_on: null }, "2026-11-09")).toBe(false);
    expect(voucherAvailable({ status: "cancelled", expires_on: null }, "2026-11-09")).toBe(false);
    expect(voucherAvailable({ status: "active", expires_on: null }, "2026-11-09")).toBe(true);
  });
  it("lässt Gutscheine bis einschließlich Ablaufdatum in Berlin gelten", () => {
    expect(voucherAvailable({ status: "active", expires_on: "2026-11-09" }, "2026-11-09")).toBe(true);
    expect(voucherAvailable({ status: "active", expires_on: "2026-11-08" }, "2026-11-09")).toBe(false);
    expect(voucherToday(new Date("2026-11-09T23:30:00Z"))).toBe("2026-11-10");
  });
  it("weist abgelaufene, zukünftige und ungültige Sitzungen ab", () => {
    const now = Date.parse("2026-11-09T20:39:00Z");
    expect(validStaffSession("2026-11-09T20:00:00Z", now)).toBe(true);
    expect(validStaffSession("2026-11-10T00:00:00Z", now)).toBe(false);
    expect(validStaffSession("invalid", now)).toBe(false);
    expect(validStaffSession("2026-10-26T20:39:00Z", now)).toBe(false);
  });
  it("erzeugt passende zufällige Codes", () => {
    const first = newVoucherCode();
    expect(VoucherCode.safeParse(first).success).toBe(true);
    expect(newVoucherCode()).not.toBe(first);
  });
});