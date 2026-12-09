import { beforeEach, expect, test } from "bun:test";
import { createApp } from "../src/app.tsx";
import { openStore, type Ledger, type Store } from "../src/store.ts";
import { SAMPLE } from "./fixtures.ts";

let store: Store;
let ledger: Ledger;
let app: ReturnType<typeof createApp>;
let cookie: string;
beforeEach(() => {
  store = openStore(":memory:");
  app = createApp(store);
  const user = store.addUser("test", "empreinte-factice", false);
  ledger = store.forUser(user.id);
  cookie = `__Host-finance-session=${store.createSession(user.id)}`;
});

const get = (path: string) => app.request(path, { headers: { cookie } });
const text = async (path: string) => (await get(path)).text();
const post = (path: string, fields: Record<string, string>) => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  return app.request(path, { method: "POST", body, headers: { cookie } });
};

test("import : aperçu, refus si illisible, capital de départ, tableau de bord", async () => {
  expect(await text("/")).toContain("Aucun relevé");
  expect(await (await post("/import/preview", { csv: SAMPLE })).text()).toContain("Contrôle réussi");

  const bad = await post("/import", { csv: SAMPLE, perf_1: "abc" });
  expect(bad.status).toBe(400);
  expect(await bad.text()).toContain("Actions\u202f: Pourcentage invalide");
  expect(ledger.accounts()).toEqual([]);

  // Actions vaut 530,00 € en février (dernier mois importé) : +6 % → 500,00 € investis.
  expect((await post("/import", { csv: SAMPLE, perf_1: "6", invested_0: "1 000" })).status).toBe(303);
  const [epargne, actions] = ledger.accounts();
  expect(epargne).toMatchObject({ baselineMonth: "2026-02", baselineInvested: 100000, baselinePerf: null });
  expect(actions).toMatchObject({ baselineMonth: "2026-02", baselineInvested: 50000, baselinePerf: 6 });

  const html = await text("/");
  expect(html).toContain("février 2026");
  expect(html).toMatch(/1\s630,00\s€/);
  expect(html).toContain('id="chart-data"');
  // Réimport : l'aperçu reprend la performance enregistrée.
  expect(await (await post("/import/preview", { csv: SAMPLE })).text()).toContain('name="perf_1" value="6"');
});

test("saisie : montant invalide, valeur vide, correction, suppression", async () => {
  const epargne = ledger.addAccount("Epargne");
  ledger.saveStatement({ month: "2026-01", accountId: epargne.id, value: 100000, deposits: null });
  expect(await text("/saisie")).toContain('value="2026-02"');
  expect(await text("/saisie?month=2026-01")).toMatch(/name="value_\d+" value="1000,00"[^>]*required/);

  const field = (value: string, deposits = "0") => ({ month: "2026-02", [`value_${epargne.id}`]: value, [`deposits_${epargne.id}`]: deposits });
  const invalid = await post("/saisie", field("abc"));
  expect(invalid.status).toBe(400);
  const invalidHtml = await invalid.text();
  expect(invalidHtml).toContain('data-unsaved="dirty"');
  expect(invalidHtml).toContain("Montant invalide");
  // Le champ fautif est marqué, relié au message et focalisé ; l'autre champ ne l'est pas.
  expect(invalidHtml).toMatch(new RegExp(`name="value_${epargne.id}"[^>]*aria-invalid="true" aria-describedby="erreur-${epargne.id}" autofocus`));
  expect(invalidHtml).not.toMatch(new RegExp(`name="deposits_${epargne.id}"[^>]*aria-invalid`));
  const empty = await post("/saisie", { ...field(""), month: "2026-01" });
  expect(await empty.text()).toContain("Valeur obligatoire");
  expect(ledger.statementsFor("2026-01").get(epargne.id)?.value).toBe(100000);

  expect((await post("/saisie", field("1 060,00", "50"))).status).toBe(303);
  expect(ledger.statementsFor("2026-02").get(epargne.id)).toEqual({ month: "2026-02", accountId: epargne.id, value: 106000, deposits: 5000 });

  expect(await text("/saisie?month=2026-02")).toContain('formaction="/saisie/supprimer"');
  const res = await post("/saisie/supprimer", { month: "2026-02", account: String(epargne.id) });
  expect(ledger.statementsFor("2026-02").size).toBe(0);
  const page = await text(res.headers.get("location")!);
  expect(page).toContain("Relevé de Epargne supprimé pour février 2026");
  expect(page).toContain('action="/saisie/restaurer"');

  // Annuler la suppression rétablit le relevé tel quel.
  const undo = await post("/saisie/restaurer", { month: "2026-02", account: String(epargne.id), value: "106000", deposits: "5000" });
  expect(await text(undo.headers.get("location")!)).toContain("Relevé de Epargne rétabli");
  expect(ledger.statementsFor("2026-02").get(epargne.id)).toEqual({ month: "2026-02", accountId: epargne.id, value: 106000, deposits: 5000 });
  // Un relevé saisi entre-temps n'est pas écrasé.
  const kept = await post("/saisie/restaurer", { month: "2026-02", account: String(epargne.id), value: "1", deposits: "" });
  expect(ledger.statementsFor("2026-02").get(epargne.id)?.value).toBe(106000);
  expect(await text(kept.headers.get("location")!)).toContain("rien n’a été rétabli");
});

test("compte ouvert en cours de suivi : versements du premier mois obligatoires", async () => {
  const epargne = ledger.addAccount("Epargne");
  ledger.saveStatement({ month: "2026-10", accountId: epargne.id, value: 170000, deposits: 0 });
  const courtier = ledger.addAccount("Courtier");
  expect(await text("/saisie?month=2026-11")).toContain("Premier relevé");

  const fields = { month: "2026-11", [`value_${epargne.id}`]: "1700", [`deposits_${epargne.id}`]: "0", [`value_${courtier.id}`]: "500" };
  const bad = await post("/saisie", { ...fields, [`deposits_${courtier.id}`]: "" });
  expect(bad.status).toBe(400);
  expect(await bad.text()).toContain("indique le montant apporté");
  expect((await post("/saisie", { ...fields, [`deposits_${courtier.id}`]: "500" })).status).toBe(303);
  expect(ledger.statementsFor("2026-11").get(courtier.id)?.deposits).toBe(50000);
});

test("comptes : capital déduit de la performance, clôture avec relevé final à 0", async () => {
  const actions = ledger.addAccount("Actions");
  ledger.saveStatement({ month: "2026-10", accountId: actions.id, value: 230000, deposits: 0 });
  expect(await text("/comptes")).toContain("crée le relevé de clôture de novembre 2026");

  const fields = { name: "Actions", color: "#123456", position: "1", baseline_month: "2026-10", baseline_perf: "15", baseline_invested: "" };
  expect((await post(`/comptes/${actions.id}`, fields)).status).toBe(303);
  expect(ledger.account(actions.id)).toMatchObject({ color: "#123456", baselineInvested: 200000, baselinePerf: 15, closed: false });

  // Sans mois, le capital de départ est effacé.
  const res = await post(`/comptes/${actions.id}`, { ...fields, baseline_month: "", baseline_perf: "", closed: "on" });
  expect(ledger.account(actions.id)).toMatchObject({ closed: true, baselineMonth: null, baselineInvested: null });
  expect(ledger.statementsFor("2026-11").get(actions.id)).toEqual({ month: "2026-11", accountId: actions.id, value: 0, deposits: -230000 });
  expect(await text(res.headers.get("location")!)).toContain("relevé de clôture créé pour novembre 2026");
});

test("derrière tailscale serve : Host en *.ts.net accepté, redirections relatives", async () => {
  const epargne = ledger.addAccount("Epargne");
  const headers = { cookie, host: "homelab.tail1234.ts.net", "x-forwarded-proto": "https", "sec-fetch-site": "same-origin" };
  expect((await app.request("https://homelab.tail1234.ts.net/", { headers })).status).toBe(200);
  const body = new FormData();
  body.set("month", "2026-10");
  body.set(`value_${epargne.id}`, "10");
  body.set(`deposits_${epargne.id}`, "0");
  const res = await app.request("http://127.0.0.1:3000/saisie", { method: "POST", body, headers });
  expect(res.headers.get("location")).toBe("/?month=2026-10&saved=1");
});

test("performance d'un compte : globale, annuelle et mois par mois", async () => {
  const actions = ledger.addAccount("Actions");
  ledger.updateAccount({ ...actions, baselineMonth: "2025-12", baselineInvested: 90000 });
  ledger.saveStatement({ month: "2025-12", accountId: actions.id, value: 100000, deposits: null });
  ledger.saveStatement({ month: "2026-01", accountId: actions.id, value: 110000, deposits: 5000 });
  ledger.saveStatement({ month: "2026-02", accountId: actions.id, value: 112000, deposits: null });
  const html = await text(`/comptes/${actions.id}`);
  expect(html).toContain("Performance annuelle");
  expect(html).toContain("Mois par mois");
  // Fin février : investi inconnu (versements de février inconnus), donc un tiret.
  expect(html).toMatch(/investi <span class="na"/);
  expect(await text("/")).toContain(`href="/comptes/${actions.id}"`);
});
