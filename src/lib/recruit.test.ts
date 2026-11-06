import { describe, expect, it, vi, afterEach } from "vitest";
import { publicRecruit, RECRUIT_DEFAULTS, RecruitConfig, activeCampaigns, verifySubmission, sendHook, CustomerReviewBody, reviewEmbed, featuredReviews } from "./recruit";

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
describe("Bewerbungen und Banner", () => {
  it("zeigt auf der Startseite nur sichtbare Bewertungen ab 4 Sternen", () => {
    const r=(rating:number,hidden=false,d="2026-11-01")=>({value:{id:"x",name:"G"+rating,rating,text:"t",created_at:d,hidden}});
    const out=featuredReviews([r(5),r(4,false,"2026-11-02"),r(3),r(1),r(5,true)]);
    expect(out.map(x=>x.name)).toEqual(["G4","G5"]);
  });
  it("akzeptiert Kundenbewertungen nur mit ganzen 1 bis 5 Sternen", () => {
    const body={action:"review",submissionToken:"a".repeat(64),name:"Gast",text:"Sehr lecker"};
    for(const rating of [1,2,3,4,5])expect(CustomerReviewBody.safeParse({...body,rating}).success).toBe(true);
    for(const rating of [0,6,2.5])expect(CustomerReviewBody.safeParse({...body,rating}).success).toBe(false);
  });
  it("gibt das Bewertungs-Versandziel niemals öffentlich aus", () => {
    const publicData=publicRecruit({...RECRUIT_DEFAULTS,reviewWebhook:"https://discord.com/api/webhooks/123/review-secret"},[]);
    expect(publicData.reviewEnabled).toBe(true);
    expect(JSON.stringify(publicData)).not.toContain("review-secret");
  });
  it("übermittelt die tatsächliche Kundenwertung im Discord-Embed", () => {
    const b=CustomerReviewBody.parse({action:"review",submissionToken:"a".repeat(64),name:"Gast",text:"Sehr lecker",rating:4});
    expect(reviewEmbed(b).fields[1]?.value).toBe("★★★★☆ (4/5)");
  });
  it("veröffentlicht niemals Discord-Webhook-URLs", () => {
    const cfg = { ...RECRUIT_DEFAULTS, applyWebhook: "https://discord.com/api/webhooks/123/private", adWebhook: "https://discord.com/api/webhooks/456/secret" };
    expect(publicRecruit(cfg, [])).not.toHaveProperty("applyWebhook");
    expect(JSON.stringify(publicRecruit(cfg, []))).not.toContain("private");
    expect(JSON.stringify(publicRecruit(cfg, []))).not.toContain("secret");
  });
  it("erlaubt ausschließlich Discord als Versandziel", async () => {
    expect(RecruitConfig.safeParse({ ...RECRUIT_DEFAULTS, applyWebhook: "https://example.org/hook" }).success).toBe(false);
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    expect(await sendHook("https://example.org/hook", {})).toBe(false);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("zeigt nur aktive Aktionen innerhalb ihres Zeitraums", () => {
    vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-01T12:00:00Z"));
    const row = (id: string, status: string, start: string, end: string) => ({ value: { id, data: { title: id, text: "Aktion", status, start, end } } });
    expect(activeCampaigns([row("aktuell", "Aktiv", "2026-11-01", "2026-11-01"), row("entwurf", "Entwurf", "2026-11-01", "2026-11-01"), row("abgelaufen", "Aktiv", "2026-10-01", "2026-10-31")]).map(c => c.id)).toEqual(["aktuell"]);
  });
  it("verlangt Herkunft und passenden Formularnachweis", () => {
    const token = "a".repeat(64);
    const request = (origin: string, cookie: string) => new Request("https://site.example/api/public/recruit", { headers: { origin, cookie } });
    expect(verifySubmission(request("https://site.example", `recruit_form=${token}`), token)).toBe(true);
    expect(verifySubmission(request("https://evil.example", `recruit_form=${token}`), token)).toBe(false);
    expect(verifySubmission(request("https://site.example", ""), token)).toBe(false);
  });
});