import { z } from "zod";

export const PanelKind = z.enum(["reviews", "ads", "support"]);
const text = (max: number) => z.string().trim().min(1, "Bitte alle Pflichtfelder ausfüllen.").max(max);
export const Review = z.object({ name: text(80), rating: z.number().int().min(1).max(5), text: text(1000), status: z.enum(["Neu", "Bearbeitet"]) });
export const Ad = z.object({ title: text(100), text: text(1000), start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), status: z.enum(["Entwurf", "Aktiv", "Beendet"]) }).refine(v => v.end >= v.start, "Das Enddatum muss nach dem Startdatum liegen.");
export const Support = z.object({ title: text(100), category: z.enum(["Website-Änderung", "Fehler melden", "Sonstiges"]), text: text(2000), status: z.enum(["Offen", "In Bearbeitung", "Erledigt"]), reply: z.string().trim().max(2000) });
export const PanelBody = z.object({ action: z.enum(["list", "save", "delete"]), token: text(100), kind: PanelKind, id: z.string().uuid().optional(), value: z.unknown().optional() });
export type Kind = z.infer<typeof PanelKind>;
export type PanelRecord = { id: string; kind: Kind; by: string; created: string; updated: string; data: Record<string, unknown> };
export function validatePanel(kind: Kind, value: unknown) {
  return (kind === "reviews" ? Review : kind === "ads" ? Ad : Support).safeParse(value);
}
export function canReadPanel(role: string, username: string, kind: Kind, row: PanelRecord) {
  return role === "admin" || (kind !== "ads" && (kind !== "support" || row.by === username));
}
export function canWritePanel(role: string, kind: Kind, action: string, existing: boolean) {
  return role === "admin" || (role === "staff" && kind !== "ads" && action === "save" && !existing);
}