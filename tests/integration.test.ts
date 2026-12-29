import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeAnthropic, para } from "./helpers";
import { photoState, withFakePhotos } from "./fake-photos.mjs";

globalThis.fetch = withFakePhotos(globalThis.fetch);
// Los navegadores no participan: se simulan sesión y cookies de Next.
const jar = new Map<string, string>();
vi.mock("next/headers", () => ({ cookies: async () => ({ get: (k: string) => (jar.has(k) ? { value: jar.get(k) } : undefined), set: (k: string, v: string) => void jar.set(k, v) }), headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("react", async (o) => ({ ...(await o<typeof import("react")>()), cache: (f: unknown) => f }));

const { db } = await import("@/server/db");
const { handlers } = await import("@/server/jobs/handlers");
const { enqueue, runDue } = await import("@/server/jobs/queue");
const { tick } = await import("@/server/jobs/tick");
const { saveCredentials } = await import("@/server/integrations/credentials");
const { createSite } = await import("@/server/site/create");
const { startWorkflow, setPaused } = await import("@/server/site/workflow");
const { approve, moveUrl, publishArticle, requestGeneration } = await import("@/server/site/articles");
const { siteHealth } = await import("@/server/site/compliance");
const { rollback, publishSite } = await import("@/server/site/publish");
const { exportSite, importAsNewSite, parseBackup, restoreInPlace } = await import("@/server/site/backup");
const { createSession, getSiteFor } = await import("@/server/auth");
const { rateLimit } = await import("@/server/ratelimit");
const { coverSvg, createAsset } = await import("@/server/site/assets");
const siteActions = await import("@/actions/sites");
const pubActions = await import("@/actions/publishing");
const contentActions = await import("@/actions/content");
const web = await import("@/app/s/[host]/[[...path]]/route");
const cron = await import("@/app/api/cron/tick/route");
const contact = await import("@/app/api/public/contact/[siteId]/route");

let ai: Awaited<ReturnType<typeof fakeAnthropic>>;
const input = { name: "Mi huerto", niche: "huertos en balcones", language: "es", country: "ES", audience: "", siteType: "blog", visualStyle: "editorial", monetizationGoal: "" };
const legal = { ownerName: "Titular de Prueba", taxId: "00000000T", address: "Calle Falsa 1", email: "hola@example.org" };
const get = (host: string, path = "/") => web.GET(new Request(`http://${host}${path}`), { params: Promise.resolve({ host, path: path.split("/").filter(Boolean) }) });
const drain = async () => { for (let i = 0; i < 60; i++) if (!(await runDue(handlers, { budgetMs: 30_000 }))) return; };

async function workspace(role: "OWNER" | "EDITOR" | "VIEWER" = "OWNER", key = true) {
  const ws = await db.workspace.create({ data: { name: "W" } });
  const user = await db.user.create({ data: { name: "Ana", email: `${Math.random()}@example.org`, passwordHash: "x", memberships: { create: { role, workspaceId: ws.id } } } });
  if (key) await saveCredentials(ws.id, "ANTHROPIC", { apiKey: "sk-ant-clave-de-prueba-000" }, {});
  return { ws, user };
}
async function login(role: "OWNER" | "EDITOR" | "VIEWER" = "OWNER") {
  const x = await workspace(role);
  jar.clear();
  await createSession(x.user.id, x.ws.id);
  return x;
}
async function readySite(wsId: string, articles = 1) {
  const s = await createSite(wsId, input);
  const cat = await db.category.create({ data: { siteId: s.id, name: "Riego", slug: "riego" } });
  for (let i = 0; i < articles; i++) await db.article.create({ data: { siteId: s.id, categoryId: cat.id, title: `Artículo ${i}`, slug: `articulo-${i}`, primaryKeyword: `clave ${i}`, metaDescription: "m".repeat(100), contentHtml: `<h2>A</h2>${para(300, `k${i}`)}`, status: "APPROVED" } });
  return s;
}
const okLegal = async (siteId: string) => { expect(await siteActions.saveLegal({ siteId, legal, regenerate: true })).toMatchObject({ ok: true }); expect(await siteActions.confirmLegal({ siteId })).toMatchObject({ ok: true }); };

beforeAll(async () => {
  ai = await fakeAnthropic();
  process.env.ANTHROPIC_BASE_URL = ai.url;
});
beforeEach(async () => {
  Object.assign(ai.state, { fail: 0, malformed: 0, stop: "" });
  ai.calls.length = 0;
  Object.assign(photoState, { calls: [], commons: true, geminiFinish: "" });
  await db.$executeRawUnsafe(`TRUNCATE "User","Workspace","Job","AuditLog","RateLimit" CASCADE`);
});
afterAll(async () => { await ai.close(); await db.$disconnect(); });

describe("proceso completo de creación", () => {
  it("va del nicho a la web publicada, y solo publica tras la revisión humana", async () => {
    const { ws, user } = await login();
    const site = await createSite(ws.id, input);
    const run = await startWorkflow(site, 2);
    await drain();
    const step = async (k: string) => (await db.workflowStep.findFirstOrThrow({ where: { runId: run.id, key: k } }));
    for (const k of ["intake", "research", "architecture", "design", "pages", "calendar", "articles"]) expect(await step(k), k).toMatchObject({ status: "COMPLETED" });
    expect((await step("review")).status).toBe("NEEDS_REVIEW");
    expect((await db.workflowRun.findUniqueOrThrow({ where: { id: run.id } })).status).toBe("NEEDS_REVIEW");

    const s = await db.site.findUniqueOrThrow({ where: { id: site.id }, include: { articles: true, pages: true, categories: { orderBy: { position: "asc" } }, keywords: true } });
    expect(s.categories.map((c) => c.name)).toEqual(["Riego", "Plagas"]);
    expect((s.theme as { background: string }).background).toBe("#ffffff"); // la IA propuso un fondo oscuro
    expect(s.keywords.length).toBe(14);
    expect(s.keywords.every((k) => k.volume === null && k.cpc === null && k.competition === null && k.difficulty === null)).toBe(true);
    expect(s.articles).toHaveLength(12);
    const written = s.articles.filter((a) => a.contentHtml);
    expect(written).toHaveLength(2);
    for (const a of written) {
      expect(a.status).toBe("IN_REVIEW");
      expect(a.contentHtml).not.toMatch(/<script|no-existe|inventada/);
      expect(a.sources).toEqual([{ title: "Fuente real", url: "https://example.org/fuente" }]);
      expect(a.featuredAssetId).toBeTruthy();
    }
    expect(s.pages.find((p) => p.type === "ABOUT")!.contentHtml).not.toContain("script");
    const report = (await db.research.findFirstOrThrow({ where: { siteId: site.id } })).report as { competitors: { name: string }[] };
    expect(report.competitors.map((c) => c.name)).toEqual(["Real"]);

    for (const a of written) await approve(a, user.id);
    await drain();
    expect((await step("review")).status).toBe("COMPLETED");
    expect(await pubActions.publishNow({ siteId: site.id })).toMatchObject({ ok: false }); // faltan los datos legales
    expect(await siteActions.saveAds({ siteId: site.id, publisherId: "pub-1234567890123456", adsEnabled: true, autoAds: false, consentMode: "GOOGLE_CMP", adsTxtExtra: "", slots: [] })).toMatchObject({ ok: true });
    await okLegal(site.id);
    await drain();
    expect((await db.workflowRun.findUniqueOrThrow({ where: { id: run.id } })).status).toBe("COMPLETED");
    const live = await db.site.findUniqueOrThrow({ where: { id: site.id } });
    expect(live.status).toBe("PUBLISHED");
    const host = `${live.slug}.localhost:3000`;
    const home = await get(host);
    expect(home.status).toBe(200);
    const html = await (await get(host, `/${written[0]!.slug}`)).text();
    expect(html).toContain("application/ld+json");
    expect(await (await get(host, "/ads.txt")).text()).toContain("pub-1234567890123456");
    expect((await get(host, "/nada")).status).toBe(404);
    // Los artículos sin aprobar no salen.
    const idea = s.articles.find((a) => !a.contentHtml)!;
    expect((await get(host, `/${idea.slug}`)).status).toBe(404);
    expect(Number((await db.aiUsage.aggregate({ where: { workspaceId: ws.id }, _sum: { costUsd: true } }))._sum.costUsd)).toBeGreaterThan(0);
  });

  it("se pausa y se reanuda", async () => {
    const { ws } = await workspace();
    const site = await createSite(ws.id, input);
    const run = await startWorkflow(site, 1);
    await setPaused(run, site, true);
    await drain();
    expect(ai.calls).toHaveLength(0);
    await setPaused(await db.workflowRun.findUniqueOrThrow({ where: { id: run.id } }), site, false);
    await drain();
    expect(ai.calls.length).toBeGreaterThan(3);
  });

  it("una clave rechazada deja el paso en error, sin reintentar en bucle, y se puede reintentar", async () => {
    await login();
    const ws = await db.workspace.findFirstOrThrow();
    const site = await createSite(ws.id, input);
    Object.assign(ai.state, { fail: 1, status: 401 });
    const run = await startWorkflow(site, 1);
    await drain();
    expect(await db.workflowStep.findFirst({ where: { runId: run.id, key: "research" } })).toMatchObject({ status: "ERROR", message: expect.stringContaining("clave") });
    expect(await pubActions.controlWorkflow({ runId: run.id, op: "retry" })).toMatchObject({ ok: true });
    await drain();
    expect((await db.workflowRun.findUniqueOrThrow({ where: { id: run.id } })).status).toBe("NEEDS_REVIEW");
  });
});

describe("control de gasto y duplicados", () => {
  it("se detiene al agotar el presupuesto", async () => {
    const { ws } = await workspace();
    await db.workspace.update({ where: { id: ws.id }, data: { monthlyAiBudgetUsd: 0 } });
    const site = await createSite(ws.id, input);
    const run = await startWorkflow(site, 1);
    await drain();
    expect(ai.calls).toHaveLength(0);
    expect((await db.workflowStep.findFirstOrThrow({ where: { runId: run.id, key: "research" } })).message).toContain("Presupuesto");
  });
  it("aplica el límite diario de artículos", async () => {
    const { ws } = await workspace();
    await db.workspace.update({ where: { id: ws.id }, data: { dailyArticleLimit: 1 } });
    const site = await createSite(ws.id, input);
    const mk = (n: number) => db.article.create({ data: { siteId: site.id, title: `T${n}`, slug: `t${n}` } });
    const [a, b] = [await mk(1), await mk(2)];
    await requestGeneration(site, a.id);
    await expect(requestGeneration(site, b.id)).rejects.toThrow("Límite");
    await expect(requestGeneration(site, a.id)).rejects.toThrow();
  });
  it("recupera un JSON mal formado y falla limpio si se repite", async () => {
    const { ws } = await workspace();
    const site = await createSite(ws.id, input);
    const a = await db.article.create({ data: { siteId: site.id, title: "T", slug: "t" } });
    await requestGeneration(site, a.id);
    await runDue(handlers, { maxJobs: 1 });
    ai.state.malformed = 1;
    await drain();
    expect((await db.article.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("IN_REVIEW");
    ai.state.stop = "refusal";
    const b = await db.article.create({ data: { siteId: site.id, title: "U", slug: "u" } });
    await requestGeneration(site, b.id);
    await drain();
    expect(await db.article.findUniqueOrThrow({ where: { id: b.id } })).toMatchObject({ status: "IDEA", contentHtml: "" });
  });
  it("regenerar un artículo publicado deja una propuesta sin tocarlo", async () => {
    const { ws } = await login();
    const site = await readySite(ws.id);
    const a = await db.article.findFirstOrThrow();
    await db.article.update({ where: { id: a.id }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    await requestGeneration(site, a.id);
    await drain();
    const now = await db.article.findUniqueOrThrow({ where: { id: a.id } });
    expect(now.contentHtml).toBe(a.contentHtml);
    expect(now.pendingDraft).toBeTruthy();
    expect(await contentActions.resolveDraft({ siteId: site.id, articleId: a.id, accept: true })).toMatchObject({ ok: true });
    const after = await db.article.findUniqueOrThrow({ where: { id: a.id }, include: { revisions: true } });
    expect(after.contentHtml).not.toBe(a.contentHtml);
    expect(after.pendingDraft).toBeNull();
    expect(after.revisions).toHaveLength(1);
  });
  it("la cola no duplica ni ejecuta dos veces, y reintenta con espera", async () => {
    let runs = 0;
    const h = { t: { run: async () => { runs++; await new Promise((r) => setTimeout(r, 50)); } }, bad: { run: async () => { throw new Error("x"); } } };
    expect(await enqueue("t", { dedupeKey: "k" })).toBe(true);
    expect(await enqueue("t", { dedupeKey: "k" })).toBe(false);
    await Promise.all([runDue(h), runDue(h), runDue(h)]);
    expect(runs).toBe(1);
    await enqueue("bad", { maxAttempts: 2 });
    await runDue(h);
    const j = await db.job.findFirstOrThrow({ where: { type: "bad" } });
    expect(j).toMatchObject({ status: "QUEUED", attempts: 1 });
    expect(+j.runAt).toBeGreaterThan(Date.now());
    await db.job.update({ where: { id: j.id }, data: { runAt: new Date(0) } });
    await runDue(h);
    expect((await db.job.findUniqueOrThrow({ where: { id: j.id } })).status).toBe("FAILED");
  });
});

describe("publicación", () => {
  it("publica, programa, redirige y vuelve atrás", async () => {
    const { ws } = await login();
    const site = await readySite(ws.id, 2);
    await okLegal(site.id);
    expect(await pubActions.publishNow({ siteId: site.id })).toMatchObject({ ok: true });
    await drain();
    let s = await db.site.findUniqueOrThrow({ where: { id: site.id } });
    const host = `${s.slug}.localhost:3000`, v1 = s.liveReleaseId!;
    expect((await get(host, "/articulo-0")).status).toBe(200);
    const a = await db.article.create({ data: { siteId: site.id, title: "Programado", slug: "programado", contentHtml: para(300, "zz"), metaDescription: "m", status: "APPROVED" } });
    expect(await publishArticle(s, a, new Date(Date.now() + 1e6))).toBe("scheduled");
    await tick(1000);
    expect((await db.article.findUniqueOrThrow({ where: { id: a.id } })).status).toBe("SCHEDULED");
    await db.article.update({ where: { id: a.id }, data: { publishedAt: new Date(Date.now() - 1000) } });
    await tick(30_000);
    expect((await get(host, "/programado")).status).toBe(200);

    const old = await db.article.findFirstOrThrow({ where: { slug: "articulo-0" } });
    await db.article.update({ where: { id: old.id }, data: { slug: "nuevo" } });
    await moveUrl(site.id, "/articulo-0", "/nuevo");
    await publishSite(site.id, "cambio");
    const r = await get(host, "/articulo-0");
    expect([r.status, r.headers.get("location")]).toEqual([301, "/nuevo"]);

    await rollback(site.id, v1);
    expect((await get(host, "/programado")).status).toBe(404);
    expect((await get(host, "/articulo-0")).status).toBe(200);
    expect(await siteActions.setSiteOnline({ siteId: site.id, online: false })).toMatchObject({ ok: true });
    expect((await get(host)).status).toBe(404);
    s = await db.site.findUniqueOrThrow({ where: { id: site.id } });
    expect(s.status).toBe("UNPUBLISHED");
  });
  it("sirve el dominio propio solo si está verificado y unifica en el principal", async () => {
    const { ws } = await login();
    const site = await readySite(ws.id);
    await okLegal(site.id);
    await publishSite(site.id, "x");
    await db.domain.create({ data: { siteId: site.id, host: "miweb.test", status: "PENDING_DNS" } });
    expect((await get("miweb.test")).status).toBe(404);
    await db.domain.update({ where: { host: "miweb.test" }, data: { status: "VERIFIED", isPrimary: true } });
    expect((await get("miweb.test")).status).toBe(200);
    const s = await db.site.findUniqueOrThrow({ where: { id: site.id } });
    const r = await get(`${s.slug}.localhost:3000`, "/articulo-0");
    expect(r.headers.get("location")).toBe("https://miweb.test/articulo-0");
    await publishSite(site.id, "dominio");
    expect(await (await get("miweb.test")).text()).toContain('rel="canonical" href="https://miweb.test/"');
  });
  it("conserva todo en la copia de seguridad, y la restaura", async () => {
    const { ws } = await login();
    const site = await readySite(ws.id, 2);
    const img = await createAsset(site.id, Buffer.from(coverSvg(site.theme as never, "s")), { alt: "", origin: "GENERATED" });
    await db.article.updateMany({ where: { siteId: site.id, slug: "articulo-0" }, data: { featuredAssetId: img.id } });
    const bytes = await exportSite(site.id);
    const other = await workspace();
    const copy = await importAsNewSite(other.ws.id, parseBackup(bytes));
    const c = await db.site.findUniqueOrThrow({ where: { id: copy.id }, include: { articles: { include: { featuredAsset: true, category: true } }, pages: true, adSlots: true } });
    expect([c.articles.length, c.pages.length, c.adSlots.length, c.adsEnabled]).toEqual([2, 6, 5, false]);
    expect(c.articles.find((a) => a.slug === "articulo-0")).toMatchObject({ featuredAsset: { siteId: copy.id }, category: { siteId: copy.id } });
    await db.article.deleteMany({ where: { siteId: site.id } });
    await restoreInPlace(site.id, parseBackup(bytes));
    expect(await db.article.count({ where: { siteId: site.id } })).toBe(2);
    expect(() => parseBackup(Buffer.from("basura"))).toThrow();
  });
});

describe("permisos y aislamiento", () => {
  it("nadie accede a las webs de otro espacio", async () => {
    const other = await workspace();
    const foreign = await readySite(other.ws.id);
    const art = await db.article.findFirstOrThrow({ where: { siteId: foreign.id } });
    const me = await login();
    const mine = await createSite(me.ws.id, input);
    await expect(getSiteFor({ user: me.user, workspace: me.ws, role: "OWNER" } as never, foreign.id)).rejects.toThrow();
    expect(await siteActions.deleteSite({ siteId: foreign.id, confirm: foreign.name })).toMatchObject({ ok: false });
    expect(await contentActions.reviewDecision({ siteId: mine.id, articleId: art.id, decision: "archive" })).toMatchObject({ ok: false });
    expect(await siteActions.saveCategory({ siteId: foreign.id, name: "Intruso" })).toMatchObject({ ok: false });
    expect(await db.site.count({ where: { id: foreign.id } })).toBe(1);
  });
  it("cada rol hace solo lo suyo y sin sesión no se hace nada", async () => {
    const v = await login("VIEWER");
    const site = await createSite(v.ws.id, input);
    expect(await siteActions.saveCategory({ siteId: site.id, name: "Nueva" })).toMatchObject({ ok: false, error: expect.stringContaining("rol") });
    await db.membership.updateMany({ data: { role: "EDITOR" } });
    expect(await siteActions.saveCategory({ siteId: site.id, name: "Nueva" })).toMatchObject({ ok: true });
    expect(await siteActions.confirmLegal({ siteId: site.id })).toMatchObject({ ok: false });
    jar.clear();
    expect(await siteActions.saveCategory({ siteId: site.id, name: "Otra" })).toMatchObject({ ok: false, error: expect.stringContaining("sesión") });
  });
  it("valida la entrada: anuncios sin Publisher ID, redirecciones en bucle", async () => {
    const { ws } = await login();
    const site = await createSite(ws.id, input);
    const base = { siteId: site.id, autoAds: false, consentMode: "BUILTIN" as const, adsTxtExtra: "", slots: [] };
    expect(await siteActions.saveAds({ ...base, publisherId: "", adsEnabled: true })).toMatchObject({ ok: false });
    expect(await siteActions.saveAds({ ...base, publisherId: "pub-12", adsEnabled: false })).toMatchObject({ ok: false });
    expect(await siteActions.addRedirect({ siteId: site.id, fromPath: "/a", toPath: "/a" })).toMatchObject({ ok: false });
    expect(await siteActions.addRedirect({ siteId: site.id, fromPath: "/a", toPath: "javascript:alert(1)" })).toMatchObject({ ok: false });
  });
  it("no se aprueba contenido insuficiente y la salud avisa de lo que falta", async () => {
    const { ws, user } = await login();
    const site = await createSite(ws.id, input);
    const a = await db.article.create({ data: { siteId: site.id, title: "Corto", slug: "corto", contentHtml: para(20), status: "IN_REVIEW" } });
    await expect(approve(a, user.id)).rejects.toThrow("insuficiente");
    expect((await siteHealth(site.id)).blockers.map((b) => b.id)).toEqual(["owner", "pending", "reviewed", "articles"]);
  });
  it("el cron exige su secreto y el límite de peticiones funciona", async () => {
    expect((await cron.GET(new Request("http://x/api/cron/tick") as never)).status).toBe(401);
    expect((await cron.GET(new Request("http://x/api/cron/tick", { headers: { authorization: "Bearer test" } }) as never)).status).toBe(200);
    const r = [];
    for (let i = 0; i < 4; i++) r.push(await rateLimit("k", 3, 60));
    expect(r).toEqual([true, true, true, false]);
  });
  it("el formulario de contacto guarda mensajes y descarta robots", async () => {
    const { ws } = await login();
    const site = await readySite(ws.id);
    await okLegal(site.id);
    await publishSite(site.id, "x");
    const send = (b: object) => contact.POST(new Request("http://x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) }) as never, { params: Promise.resolve({ siteId: site.id }) });
    const m = { name: "Luz", email: "luz@example.org", message: "Hola, tengo una duda" };
    const ok = await send({ ...m, accept: "1" });
    expect(ok.status, await ok.clone().text()).toBeLessThan(300);
    expect((await send({ ...m, accept: "1", website: "spam" })).status).toBe(200);
    expect((await send(m)).status).toBe(400);
    expect(await db.contactMessage.count()).toBe(1);
  });
});

describe("estudio de nichos", () => {
  const ask = { interests: "plantas", candidates: "", language: "es", country: "ES", avoidSensitive: true };
  it("propone nichos, descarta fuentes inventadas y valores fuera de escala", async () => {
    await login();
    const r = await contentActions.startNicheStudy(ask);
    if (!r.ok) throw new Error(r.error);
    await drain();
    const s = await db.nicheStudy.findUniqueOrThrow({ where: { id: r.data.id } });
    expect(s.status).toBe("COMPLETED");
    const report = s.report as { niches: { name: string; ease: number; competitors: { url: string }[] }[] };
    expect(report.niches.map((n) => n.name)).toEqual(["Furgonetas camper de alquiler", "Huertos en balcones pequeños"]);
    expect(report.niches[0]!.ease).toBe(5);
    expect(report.niches[0]!.competitors).toEqual([{ name: "Real", url: "https://example.org/fuente" }]);
    expect(s.metrics).toEqual([]);
  });
  it("compara la lista propia, la valida y no la ve otro espacio", async () => {
    await login();
    expect(await contentActions.startNicheStudy({ ...ask, candidates: "solo uno" })).toMatchObject({ ok: false });
    expect(await contentActions.startNicheStudy({ ...ask, candidates: Array.from({ length: 9 }, (_, i) => `nicho ${i}`).join("\n") })).toMatchObject({ ok: false });
    const r = await contentActions.startNicheStudy({ ...ask, candidates: "huertos\nfurgonetas\n\nhuertos" });
    if (!r.ok) throw new Error(r.error);
    expect((await db.nicheStudy.findUniqueOrThrow({ where: { id: r.data.id } })).candidates).toEqual(["huertos", "furgonetas"]);
    await login();
    await contentActions.deleteNicheStudy({ id: r.data.id });
    expect(await db.nicheStudy.count({ where: { id: r.data.id } })).toBe(1);
  });
  it("si la IA falla, el estudio queda con su error", async () => {
    await login();
    ai.state.fail = 99; ai.state.status = 401;
    const r = await contentActions.startNicheStudy(ask);
    if (!r.ok) throw new Error(r.error);
    await drain();
    ai.state.status = 529;
    expect(await db.nicheStudy.findUniqueOrThrow({ where: { id: r.data.id } })).toMatchObject({ status: "ERROR", error: expect.any(String) });
  });
});

describe("fotografías", () => {
  const PEXELS = "clave-pexels-de-prueba-000", GEMINI = "clave-gemini-de-prueba-000";
  async function generated(wsId: string, imageMode = "free") {
    const s = await createSite(wsId, { ...input, imageMode });
    const a = await db.article.create({ data: { siteId: s.id, title: "Riego", slug: "riego", primaryKeyword: "riego" } });
    await requestGeneration(s, a.id);
    await drain();
    return { site: s, article: await db.article.findUniqueOrThrow({ where: { id: a.id }, include: { featuredAsset: true } }), assets: await db.asset.findMany({ where: { siteId: s.id }, orderBy: { createdAt: "asc" } }) };
  }
  it("sin claves usa Commons: portada y dos fotos en el texto, distintas y acreditadas", async () => {
    const { ws } = await workspace();
    const { site, article, assets } = await generated(ws.id);
    expect(article.status).toBe("IN_REVIEW");
    expect(article.featuredAsset).toMatchObject({ origin: "COMMONS", license: "CC BY-SA 4.0", attribution: "Autora Commons, Wikimedia Commons" });
    expect(assets).toHaveLength(3);
    expect(new Set(assets.map((x) => x.sourceUrl)).size).toBe(3);
    expect(article.contentHtml.match(/<img /g)).toHaveLength(2);
    // La primera va en su sección, tras el primer párrafo.
    expect(article.contentHtml).toMatch(/<h2>Dos<\/h2>\s*<p>[^<]*<\/p>\s*<img src="\/media\//);
    const { loadSiteData } = await import("@/server/site/load");
    const { renderSite } = await import("@/server/render");
    const html = renderSite(await loadSiteData(site.id, { includeDrafts: true }), { origin: "https://x.es", apiOrigin: "https://p.es" }).find((f) => f.path === "/riego")!.body;
    expect(html.match(/<figcaption>/g)).toHaveLength(3);
    // Al rehacer el texto, las fotos que ya estaban se conservan y no se añaden más.
    await requestGeneration(site, article.id);
    await drain();
    const again = await db.article.findUniqueOrThrow({ where: { id: article.id } });
    expect(again.contentHtml.match(/<img /g)).toHaveLength(2);
    expect(await db.asset.count({ where: { siteId: site.id } })).toBe(3);
  });
  it("con Pexels conectado busca allí primero", async () => {
    const { ws } = await workspace();
    await saveCredentials(ws.id, "PEXELS", { apiKey: PEXELS }, {});
    const { article } = await generated(ws.id);
    expect(article.featuredAsset).toMatchObject({ origin: "PEXELS", attribution: "Fotógrafa Pexels, Pexels", sourceUrl: expect.stringContaining("https://www.pexels.com/photo/") });
    expect(photoState.calls.some((c: { url: string }) => c.url.includes("wikimedia"))).toBe(false);
  });
  it("genera con IA, apunta el gasto y lo indica en la web", async () => {
    const { ws } = await workspace();
    await saveCredentials(ws.id, "GEMINI", { apiKey: GEMINI }, {});
    const { site, article, assets } = await generated(ws.id, "ai");
    expect(assets.map((a) => a.origin)).toEqual(["AI", "AI", "AI"]);
    expect(article.featuredAlt).toBe("Regadera");
    const usage = await db.aiUsage.findMany({ where: { workspaceId: ws.id, task: "image" } });
    expect(usage).toHaveLength(3);
    expect(Number(usage[0]!.costUsd)).toBeCloseTo(0.06725, 5);
    const { loadSiteData } = await import("@/server/site/load");
    const { renderSite } = await import("@/server/render");
    const html = renderSite(await loadSiteData(site.id, { includeDrafts: true }), { origin: "https://x.es", apiOrigin: "https://p.es" }).find((f) => f.path === "/riego")!.body;
    expect(html.match(/Imagen generada con inteligencia artificial/g)).toHaveLength(3);
  });
  it("si no hay foto, el artículo sigue con una ilustración", async () => {
    const { ws } = await workspace();
    photoState.commons = false;
    const { article, assets } = await generated(ws.id);
    expect(article).toMatchObject({ status: "IN_REVIEW", featuredAsset: { origin: "GENERATED" } });
    expect(assets).toHaveLength(1);
    photoState.calls.length = 0;
    await generated(ws.id, "illustration");
    expect(photoState.calls).toEqual([]);
  });
  it("si Gemini se niega usa una foto libre, y respeta el presupuesto", async () => {
    const { ws } = await workspace();
    await saveCredentials(ws.id, "GEMINI", { apiKey: GEMINI }, {});
    photoState.geminiFinish = "IMAGE_SAFETY";
    expect((await generated(ws.id, "ai")).article.featuredAsset?.origin).toBe("COMMONS");
    const { generatePhoto } = await import("@/server/integrations/gemini");
    await db.workspace.update({ where: { id: ws.id }, data: { monthlyAiBudgetUsd: 0 } });
    photoState.calls.length = 0;
    await expect(generatePhoto({ workspaceId: ws.id, siteId: "x" }, "una maceta")).rejects.toThrow(/Presupuesto/);
    expect(photoState.calls).toEqual([]);
  });
  it("el editor elige, genera y no puede descargar de otros servidores", async () => {
    const { ws } = await login();
    const s = await readySite(ws.id);
    const ref = { siteId: s.id, articleId: (await db.article.findFirstOrThrow({ where: { siteId: s.id } })).id };
    const { connect } = await import("@/actions/workspace");
    expect(await connect({ provider: "PEXELS", apiKey: "otra-clave-cualquiera-1234" })).toMatchObject({ ok: false, error: "Pexels no acepta la clave." });
    expect(await connect({ provider: "GEMINI", apiKey: "otra-clave-cualquiera-1234" })).toMatchObject({ ok: false, error: "Gemini no acepta la clave." });
    expect(await contentActions.addContentImage({ siteId: s.id, choice: { source: "ai", prompt: "una maceta" } })).toMatchObject({ ok: false });
    expect(await connect({ provider: "PEXELS", apiKey: PEXELS })).toMatchObject({ ok: true });
    expect(await connect({ provider: "GEMINI", apiKey: GEMINI })).toMatchObject({ ok: true });
    const r = await contentActions.findImages({ siteId: s.id, provider: "pexels", query: "riego" });
    if (!r.ok) throw new Error(r.error);
    const { thumb: _, ...hit } = r.data[0]!;
    expect(await contentActions.setFeaturedImage({ ...ref, choice: { source: "free", ...hit } })).toMatchObject({ ok: true, data: { alt: "riego 1" } });
    for (const bad of [{ url: "http://169.254.169.254/x" }, { url: "https://evil.example/x.jpg" }, { url: "https://images.pexels.com:8443/x.jpg" }, { pageUrl: "https://evil.example/" }])
      expect(await contentActions.setFeaturedImage({ ...ref, choice: { source: "free", ...hit, ...bad } })).toMatchObject({ ok: false, error: "Origen de imagen no permitido." });
    expect(await contentActions.addContentImage({ siteId: s.id, choice: { source: "ai", prompt: "una maceta" } })).toMatchObject({ ok: true, data: { src: expect.stringMatching(/^\/media\//), alt: "una maceta" } });
    expect(await contentActions.setFeaturedImage({ ...ref, choice: null })).toMatchObject({ ok: true });
  });
});
