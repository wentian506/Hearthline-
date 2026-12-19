import express from "express";
import fs from "fs";
import { randomUUID, createHmac } from "crypto";
import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, PutCommand, ScanCommand, UpdateCommand, GetCommand } from "@aws-sdk/lib-dynamodb";
import { S3Client, PutObjectCommand, GetObjectCommand, HeadBucketCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";
import { SNSClient, PublishCommand, GetTopicAttributesCommand } from "@aws-sdk/client-sns";

const { AWS_REGION, TABLE_NAME, BUCKET_NAME, TOPIC_ARN } = process.env;
const AWS = !!(AWS_REGION && TABLE_NAME);
const db = AWS ? DynamoDBDocumentClient.from(new DynamoDBClient({ region: AWS_REGION })) : null;
const s3 = AWS && BUCKET_NAME ? new S3Client({ region: AWS_REGION, forcePathStyle: !!process.env.AWS_ENDPOINT_URL }) : null;
const sns = AWS && TOPIC_ARN ? new SNSClient({ region: AWS_REGION }) : null;

const events = [];
const ev = (svc, op, t0, note = "") => { events.unshift({ t: Date.now(), svc, op, ms: Date.now() - t0, note }); events.length = Math.min(events.length, 40); };
const FILE = "data.json";
const local = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, "utf8")) : []);
const save = (d) => fs.writeFileSync(FILE, JSON.stringify(d, null, 2));

const app = express();
app.use(express.json()):
fs.mkdirSync("uploads", { recursive: true });
app.use("/uploads", express.static("uploads", { maxAge: "1h" }));
const SECRET = process.env.SESSION_SECRET || randomUUID();
const sign = (o) => { const b = Buffer.from(JSON.stringify(o)).toString("base64url"); return b + "." + createHmac("sha256", SECRET).update(b).digest("base64url"); };
const unsign = (t) => { try { const [b, g] = t.split("."); if (g === createHmac("sha256", SECRET).update(b).digest("base64url")) return JSON.parse(Buffer.from(b, "base64url")); } catch {} return null; };
app.use((req, _, next) => { const m = (req.headers.cookie || "").match(/hl=([^;]+)/); req.user = m ? unsign(m[1]) : null; next(); });
const login = (res, u) => res.setHeader("Set-Cookie", `hl=${sign(u)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800${(process.env.BASE_URL || "").startsWith("https") ? "; Secure" : ""}`);
const needUser = (req, res, next) => (req.user ? next() : res.status(401).json({ error: "sign in" }));
const G = { id: process.env.GOOGLE_CLIENT_ID, sec: process.env.GOOGLE_CLIENT_SECRET, base: process.env.BASE_URL || "http://localhost:3000" };
app.get("/api/auth-mode", (_, res) => res.json({ google: !!(G.id && G.sec) }));
const GU = { auth: process.env.GOOGLE_AUTH_URL || "https://accounts.google.com/o/oauth2/v2/auth", token: process.env.GOOGLE_TOKEN_URL || "https://oauth2.googleapis.com/token", info: process.env.GOOGLE_USERINFO_URL || "https://www.googleapis.com/oauth2/v3/userinfo" };
const ck = (req, k) => ((req.headers.cookie || "").match(new RegExp("(?:^|; )" + k + "=([^;]*)")) || [])[1];
const safeNext = (n) => (typeof n === "string" && /^\/[^/\\]/.test(n) ? n : "/dashboard");
const SEC = G.base.startsWith("https") ? "; Secure" : "";
if (G.id && !process.env.SESSION_SECRET) console.warn("WARNING: set SESSION_SECRET so sign-ins survive restarts.");
app.get("/auth/google", (req, res) => {
  if (!G.id) return res.redirect("/signin");
  const st = randomUUID();
  res.setHeader("Set-Cookie", [`hs=${st}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${SEC}`, `hn=${encodeURIComponent(safeNext(req.query.next))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=600${SEC}`]);
  res.redirect(GU.auth + "?" + new URLSearchParams({ client_id: G.id, redirect_uri: G.base + "/auth/google/callback", response_type: "code", scope: "openid email profile", state: st, prompt: "select_account" }));
});
app.get("/auth/google/callback", async (req, res) => { try {
  if (!req.query.code || !req.query.state || req.query.state !== ck(req, "hs")) throw new Error("state mismatch");
  const t = await (await fetch(GU.token, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code: req.query.code, client_id: G.id, client_secret: G.sec, redirect_uri: G.base + "/auth/google/callback", grant_type: "authorization_code" }) })).json();
  if (!t.access_token) throw new Error("no token");
  const u = await (await fetch(GU.info, { headers: { Authorization: "Bearer " + t.access_token } })).json();
  if (!u.email || u.email_verified === false) throw new Error("unverified email");
  login(res, { name: u.name || u.email.split("@")[0], email: u.email.toLowerCase(), pic: u.picture });
  res.redirect(safeNext(decodeURIComponent(ck(req, "hn") || "")));
} catch (e) { console.error("Google sign-in failed:", e.message); res.redirect("/signin?error=1"); } });
app.post("/auth/demo", (req, res) => { if (G.id) return res.status(403).json({ error: "use google" });
  const name = String(req.body.name || "").trim().slice(0, 40), email = String(req.body.email || "").trim().toLowerCase().slice(0, 80);
  if (!name || !/.+@.+/.test(email)) return res.status(400).json({ error: "name + valid email" }); login(res, { name, email }); res.json({ ok: true }); });
app.post("/auth/logout", (_, res) => { res.setHeader("Set-Cookie", "hl=; Path=/; Max-Age=0"); res.json({ ok: true }); });
const UF = "users.json"; const lu = () => (fs.existsSync(UF) ? JSON.parse(fs.readFileSync(UF, "utf8")) : {});
const getP = async (e) => (AWS ? (await db.send(new GetCommand({ TableName: TABLE_NAME, Key: { id: "user#" + e } }))).Item || {} : lu()[e] || {});
app.get("/api/me", async (req, res) => res.json(req.user ? { ...req.user, profile: await getP(req.user.email) } : null));
app.put("/api/profile", needUser, async (req, res) => { const b = req.body;
  const p = { area: String(b.area || "").slice(0, 60), phone: String(b.phone || "").slice(0, 30), role: ["needs help", "volunteer", "both"].includes(b.role) ? b.role : "both" };
  if (AWS) await db.send(new PutCommand({ TableName: TABLE_NAME, Item: { id: "user#" + req.user.email, kind: "user", ...p } })); else { const u = lu(); u[req.user.email] = p; fs.writeFileSync(UF, JSON.stringify(u)); }
  res.json(p); });
const br = AWS && process.env.BEDROCK_MODEL_ID ? new BedrockRuntimeClient({ region: AWS_REGION }) : null;
app.post("/api/assistant", async (req, res) => {
  const s = String(req.body.message || "").slice(0, 500), q = s.toLowerCase();
  const items = (AWS ? (await db.send(new ScanCommand({ TableName: TABLE_NAME }))).Items : local()).filter((i) => i.kind === "need" || i.kind === "offer");
  const open = items.filter((i) => i.kind === "need" && i.status === "open"), crit = open.filter((i) => i.urgency === "critical");
  const R = [[/critical|urgent|emergency/, `Mark it "critical" when posting and volunteers get an instant SNS alert. ${crit.length} critical need(s) are open now.`],
    [/who|open|near|now/, open.length ? `${open.length} open need(s): ` + open.slice(0, 3).map((i) => `${i.title} (${i.area})`).join("; ") + ". Open the dashboard and press respond to help." : "No open needs right now. You can post an offer on the dashboard."],
    [/ask|request|help me|blanket|shelter|food|meal/, "To ask for help: sign in, open the Dashboard, choose need under New dispatch, add what and where, then post. If it cannot wait, mark it critical."],
    [/volunteer|offer|give|donate|respond/, `To help: press respond on an open need (${open.length} open now) or post an offer. Claiming it means nobody duplicates your help.`],
    [/deliver|claim|status|process|work/, "Every request moves Posted → Claimed → Delivered. The helper marks it delivered once it reaches the person."],
    [/aws|dynamo|s3|sns|bedrock/, "Hearthline runs on AWS: DynamoDB stores requests, S3 stores photos, SNS sends critical alerts, and Bedrock can power me."],
    [/safe|privacy|phone/, "Your phone number is shown only on your request so a helper can reach you. Avoid sensitive details in photos."],
    [/^(hi|hello|hey)\b/, "Hi! I'm Ember, the Hearthline assistant. Ask me how to request help, volunteer, or what's open right now."]];
  let reply = (R.find(([r]) => r.test(q)) || [0, `Right now there are ${open.length} open needs (${crit.length} critical). Ask me how to request help, volunteer, or how delivery works.`])[1], mode = "offline";
  if (br) { try { const r = await br.send(new ConverseCommand({ modelId: process.env.BEDROCK_MODEL_ID, system: [{ text: `You are Ember, the brief, kind assistant of Hearthline, a winter relief board. Live data: ${open.length} open needs, ${crit.length} critical. Answer in under 60 words.` }], messages: [{ role: "user", content: [{ text: s }] }] })); reply = r.output.message.content[0].text; mode = "bedrock"; } catch {} }
  res.json({ reply, mode }); });
app.use(express.static("public", { extensions: ["html"] }));

app.get("/api/health", (_, res) => res.json({ mode: AWS ? "aws" : "local", s3: !!s3, sns: !!sns }));

const clients = new Set();
const push = () => clients.forEach((r) => r.write(`data: ${Date.now()}\n\n`));
app.get("/api/stream", (req, res) => { res.set({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive", "X-Accel-Buffering": "no" }); res.write("retry: 3000\n\n"); clients.add(res); req.on("close", () => clients.delete(res)); });
app.get("/api/aws-check", async (_, res) => {
  const o = { mode: AWS ? "aws" : "local", dynamodb: false, s3: false, sns: false, bedrock: !!br };
  if (AWS) {
    try { await db.send(new ScanCommand({ TableName: TABLE_NAME, Limit: 1 })); o.dynamodb = true; } catch (e) { o.dynamodbError = e.name; }
    if (s3) try { await s3.send(new HeadBucketCommand({ Bucket: BUCKET_NAME })); o.s3 = true; } catch (e) { o.s3Error = e.name; }
    if (sns) try { await sns.send(new GetTopicAttributesCommand({ TopicArn: TOPIC_ARN })); o.sns = true; } catch (e) { o.snsError = e.name; }
  }
  res.json(o);
});
app.get("/api/events", (_, res) => res.json(events));

app.get("/api/requests", async (_, res) => {
  const t0 = Date.now();
  let items = (AWS ? (await db.send(new ScanCommand({ TableName: TABLE_NAME }))).Items : local()).filter((i) => i.kind === "need" || i.kind === "offer");
  if (s3) items = await Promise.all(items.map(async (i) => i.photoKey
    ? { ...i, photoUrl: await getSignedUrl(s3, new GetObjectCommand({ Bucket: BUCKET_NAME, Key: i.photoKey }), { expiresIn: 3600 }) } : i));
  else items = items.map((i) => (i.photoKey && !i.photoKey.startsWith("photos/") ? { ...i, photoUrl: "/uploads/" + i.photoKey } : i));
  ev(AWS ? "DynamoDB" : "LOCAL", AWS ? "Scan" : "readFile", t0, items.length + " items");
  res.json(items.sort((a, b) => b.createdAt - a.createdAt));
});

app.post("/api/requests", needUser, async (req, res) => {
  const { kind, title, area, people, urgency, contact, photoKey } = req.body;
  if (!title || !area || !["need", "offer"].includes(kind)) return res.status(400).json({ error: "kind, title, area required" });
  const t0 = Date.now();
  const item = { id: randomUUID(), kind, title: String(title).slice(0, 80), area: String(area).slice(0, 60),
    people: Math.max(1, Number(people) || 1), urgency: urgency || "normal", contact: String(contact || "").slice(0, 60),
    photoKey: /^(photos\/[a-f0-9-]{36}|[a-f0-9-]{36}\.(jpg|png|webp|gif))$/.test(photoKey || "") ? photoKey : null, createdBy: req.user.email, by: req.user.name, status: "open", claimedBy: null, createdAt: Date.now() };
  if (AWS) await db.send(new PutCommand({ TableName: TABLE_NAME, Item: item }));
  else save([item, ...local()]);
  ev(AWS ? "DynamoDB" : "LOCAL", AWS ? "PutItem" : "writeFile", t0, item.title);
  if (sns && item.kind === "need" && item.urgency === "critical")
    await sns.send(new PublishCommand({ TopicArn: TOPIC_ARN, Subject: "CRITICAL winter need",
      Message: `${item.title} in ${item.area} for ${item.people} people. Contact: ${item.contact}` })).catch((e) => console.error("SNS failed:", e.name));
  if (item.kind === "need" && item.urgency === "critical") ev(sns ? "SNS" : "LOCAL", sns ? "Publish" : "alert(skipped)", Date.now(), "critical dispatch");
  push(); res.status(201).json(item);
});

app.post("/api/requests/:id/claim", needUser, async (req, res) => {
  const name = req.user.name.slice(0, 40);
  if (AWS) {
    try {
      await db.send(new UpdateCommand({ TableName: TABLE_NAME, Key: { id: req.params.id },
        UpdateExpression: "SET #s = :c, claimedBy = :n", ConditionExpression: "#s = :o",
        ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":c": "claimed", ":n": name, ":o": "open" } }));
    } catch { return res.status(409).json({ error: "already claimed" }); }
  } else {
    const d = local(); const i = d.find((x) => x.id === req.params.id);
    if (!i || i.status !== "open") return res.status(409).json({ error: "already claimed" });
    Object.assign(i, { status: "claimed", claimedBy: name }); save(d);
  }
  ev(AWS ? "DynamoDB" : "LOCAL", AWS ? "UpdateItem(cond)" : "claim", Date.now(), name); push();
  res.json({ ok: true });
});

app.post("/api/requests/:id/deliver", needUser, async (req, res) => {
  const t0 = Date.now();
  if (AWS) {
    try { await db.send(new UpdateCommand({ TableName: TABLE_NAME, Key: { id: req.params.id }, UpdateExpression: "SET #s = :d",
      ConditionExpression: "#s = :c", ExpressionAttributeNames: { "#s": "status" }, ExpressionAttributeValues: { ":d": "delivered", ":c": "claimed" } }));
    } catch { return res.status(409).json({ error: "not in claimed state" }); }
  } else {
    const d = local(); const i = d.find((x) => x.id === req.params.id);
    if (!i || i.status !== "claimed") return res.status(409).json({ error: "not in claimed state" });
    i.status = "delivered"; save(d);
  }
  ev(AWS ? "DynamoDB" : "LOCAL", AWS ? "UpdateItem(deliver)" : "deliver", t0, "fulfilled"); push();
  res.json({ ok: true });
});

app.put("/api/upload-local/:key", needUser, express.raw({ type: "image/*", limit: "8mb" }), (req, res) => {
  if (!/^[a-f0-9-]{36}\.(jpg|png|webp|gif)$/.test(req.params.key) || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: "bad upload" });
  fs.writeFileSync("uploads/" + req.params.key, req.body); ev("LOCAL", "saveImage", Date.now(), Math.round(req.body.length / 1024) + " KB"); res.json({ ok: true });
});
app.post("/api/upload-url", needUser, async (req, res) => {
  const ct = String(req.body.contentType || "image/jpeg");
  if (!/^image\/(jpeg|png|webp|gif)$/.test(ct)) return res.status(400).json({ error: "image only" });
  if (!s3) { const key = randomUUID() + "." + { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" }[ct]; return res.json({ url: `/api/upload-local/${key}`, key, local: true }); }
  const t0 = Date.now();
  const key = `photos/${randomUUID()}`;
  const url = await getSignedUrl(s3, new PutObjectCommand({ Bucket: BUCKET_NAME, Key: key, ContentType: ct }), { expiresIn: 300 });
  ev("S3", "presign PUT", t0, key.slice(7, 15));
  res.json({ url, key });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Hearthline running on http://localhost:${PORT} (${AWS ? "AWS" : "LOCAL"} mode)`));
