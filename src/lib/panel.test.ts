import { describe, expect, it } from "vitest";
import { canReadPanel, canWritePanel, validatePanel, type PanelRecord } from "./panel";

describe("Mitarbeiter-Menüs", () => {
  const ticket: PanelRecord = { id: "ticket", kind: "support", by: "lars", created: "", updated: "", data: {} };
  it("zeigt Mitarbeitern nur eigene Supportanfragen", () => {
    expect(canReadPanel("staff", "ben", "support", ticket)).toBe(false);
    expect(canReadPanel("staff", "lars", "support", ticket)).toBe(true);
    expect(canReadPanel("admin", "ben", "support", ticket)).toBe(true);
  });
  it("erlaubt Werbeverwaltung ausschließlich Admins", () => {
    expect(canWritePanel("staff", "ads", "save", false)).toBe(false);
    expect(canWritePanel("admin", "ads", "save", false)).toBe(true);
  });
  it("Mitarbeiter können Anfragen einreichen, nicht bearbeiten oder löschen", () => {
    expect(canWritePanel("staff", "support", "save", false)).toBe(true);
    expect(canWritePanel("staff", "support", "save", true)).toBe(false);
    expect(canWritePanel("staff", "support", "delete", true)).toBe(false);
  });
  it("akzeptiert nur ein bis fünf Sterne", () => {
    const value = { name: "Gast", text: "Gut", status: "Neu" };
    expect(validatePanel("reviews", { ...value, rating: 0 }).success).toBe(false);
    expect(validatePanel("reviews", { ...value, rating: 5 }).success).toBe(true);
    expect(validatePanel("reviews", { ...value, rating: 6 }).success).toBe(false);
  });
  it("verhindert Werbezeiträume mit einem Ende vor dem Start", () => {
    expect(validatePanel("ads", { title: "Aktion", text: "Angebot", start: "2026-11-02", end: "2026-11-01", status: "Entwurf" }).success).toBe(false);
  });
});