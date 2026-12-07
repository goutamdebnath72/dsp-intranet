// Run (from the project root): npx tsx --tsconfig tsconfig.selftest.json src/lib/mdPortraits/route.selftest.ts
// The portrait route and store on an in-memory table and invented bytes (never a real portrait): who may read, what is refused, what is answered.
import { createPortraitRoute } from "./route";
import { createPortraitStore, sha256Of, type PortraitQuery } from "./store";

let pass = 0, fail = 0;
const ok = (name: string, c: boolean, d = "") => { if (c) pass++; else { fail++; console.log("FAIL", name, d); } };

type Row = { id: string; position: number; name: string; from: string; to: string | null; mime: string; bytes: Uint8Array; sha: string; len: number };
const rows = new Map<string, Row>();
let statements: string[] = [];
const query: PortraitQuery = async (sql, params = []) => {
  statements.push(sql.trim().split(/\s+/)[0].toUpperCase());
  if (/^\s*SELECT mime/i.test(sql)) { const r = rows.get(String(params[0])); return r ? [{ mime: r.mime, bytes: r.bytes, sha256: r.sha }] : []; }
  if (/^\s*INSERT/i.test(sql)) { rows.set(String(params[0]), { id: String(params[0]), position: Number(params[1]), name: String(params[2]), from: String(params[3]), to: params[4] as string | null, mime: String(params[5]), bytes: params[6] as Uint8Array, len: Number(params[7]), sha: String(params[8]) }); return []; }
  if (/^\s*SELECT id, position/i.test(sql)) return [...rows.values()].sort((a, b) => a.position - b.position).map((r) => ({ id: r.id, position: r.position, sha256: r.sha, bytes_len: r.len }));
  throw new Error("unexpected sql: " + sql);
};

const bytes = new Uint8Array(40); bytes.set([0x52, 0x49, 0x46, 0x46], 0); // invented, 'RIFF'
const store = createPortraitStore(query);

async function main() {
  await store.save({ id: "sen", position: 1, name: "K K Sen", from: "1956-08-14", to: "1960-11-08", mime: "image/webp", bytes });
  ok("the store keeps the picture with its length and its SHA-256 fingerprint", rows.get("sen")!.len === 40 && rows.get("sen")!.sha === sha256Of(bytes) && rows.get("sen")!.sha.length === 64);
  ok("the store only reads and writes (INSERT / SELECT): it never deletes", statements.every((s) => s === "INSERT" || s === "SELECT"));
  ok("the store reads it back, and gives null for what is not there", (await store.get("sen"))!.sha256 === sha256Of(bytes) && (await store.get("nobody")) === null);
  ok("the summary lists what is kept, in order, without the pictures", JSON.stringify(await store.summary()) === JSON.stringify([{ id: "sen", position: 1, sha256: sha256Of(bytes), length: 40 }]));

  let signedIn = true;
  const get = createPortraitRoute({ signedIn: async () => signedIn, query: async () => query });
  const req = (dest?: string, extra: Record<string, string> = {}) => new Request("http://app.test/api/md-portrait/sen", { headers: { ...(dest ? { "sec-fetch-dest": dest } : {}), ...extra } });

  ok("a signed-in person's page gets the picture, with its type and fingerprint", await (async () => { const r = await get(req("image"), "sen"); return r.status === 200 && r.headers.get("content-type") === "image/webp" && r.headers.get("etag") === `"${sha256Of(bytes)}"` && (await r.arrayBuffer()).byteLength === 40; })());
  ok("so does the app's own script (the lightbox)", (await get(req("empty"), "sen")).status === 200);
  ok("the picture is never cached for another person (private, no-cache) and never sniffed", await (async () => { const r = await get(req("image"), "sen"); return r.headers.get("cache-control") === "private, no-cache" && r.headers.get("x-content-type-options") === "nosniff"; })());
ok("the picture cannot be embedded by another site or indexed by a search engine (Cross-Origin-Resource-Policy same-origin, noindex)", await (async () => { const r = await get(req("image"), "sen"); return r.headers.get("cross-origin-resource-policy") === "same-origin" && /noindex/.test(r.headers.get("x-robots-tag") ?? ""); })());
  ok("the browser's repeat request with the fingerprint is answered 304 with no bytes", await (async () => { const r = await get(req("image", { "if-none-match": `"${sha256Of(bytes)}"` }), "sen"); return r.status === 304 && (await r.arrayBuffer()).byteLength === 0; })());
  ok("opened on its own (address typed, new tab, frame, embed) it is refused: 403", (await get(req("document"), "sen")).status === 403 && (await get(req("iframe"), "sen")).status === 403 && (await get(req("embed"), "sen")).status === 403);
  signedIn = false;
  ok("nobody signed in: 401, and the database is not even asked", await (async () => { statements = []; const r = await get(req("image"), "sen"); return r.status === 401 && statements.length === 0; })());
  signedIn = true;
  ok("an id that is not one of the heads (a guess, an injection) is 404 and never reaches the database", await (async () => { statements = []; const a = await get(req("image"), "x' OR '1'='1"), b = await get(req("image"), "../../etc/passwd"); return a.status === 404 && b.status === 404 && statements.length === 0; })());
  ok("a head with no picture loaded yet is 404 (the card shows the initials)", (await get(req("image"), "neogi")).status === 404);
  const broken = createPortraitRoute({ signedIn: async () => true, query: async () => async () => { throw new Error("relation does not exist"); } });
  ok("a missing table or a broken connection is 404, never an error page or a leaked message", await (async () => { const r = await broken(req("image"), "sen"); return r.status === 404 && (await r.text()) === ""; })());

  console.log(`mdPortraits: ${pass} passed, ${fail} failed`);
  if (fail) process.exit(1);
}
void main();
