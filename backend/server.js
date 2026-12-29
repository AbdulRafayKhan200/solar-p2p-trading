const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { ethers } = require("ethers");
const db = require("./db");
const { provider, contract } = require("./chain");

const { JWT_SECRET, ADMIN_PASSWORD, ORACLE_KEY } = process.env;
if (!JWT_SECRET || !ADMIN_PASSWORD || !ORACLE_KEY) throw new Error(".env mein values missing hain");

db.prepare("INSERT OR IGNORE INTO users(username,password,role,approved) VALUES('admin',?,'admin',1)")
  .run(bcrypt.hashSync(ADMIN_PASSWORD, 10));

const app = express();
app.use(cors({ origin: ["http://localhost:3000", "http://localhost:5173"] }), express.json({ limit: "10kb" }));
app.use(require("./security"));
app.get("/api/health", async (req, res) => {
  const chain = await provider.getBlockNumber().then((block) => ({ up: true, block })).catch(() => ({ up: false }));
  res.json({ status: chain.up ? "ok" : "degraded", uptime: Math.round(process.uptime()), chain });
});

const log = (actor, action) => db.prepare("INSERT INTO logs(actor,action) VALUES(?,?)").run(actor, action);
const fail = (res, code, error) => res.status(code).json({ error });

function auth(role) {
  return (req, res, next) => {
    try { req.user = jwt.verify((req.headers.authorization || "").slice(7), JWT_SECRET); }
    catch { return fail(res, 401, "Login required"); }
    if (role && req.user.role !== role) return fail(res, 403, "Not allowed");
    next();
  };
}

app.post("/api/register", (req, res) => {
  const { username, password, wallet } = req.body || {};
  if (!/^\w{3,20}$/.test(username) || typeof password !== "string" || password.length < 8 || !ethers.isAddress(wallet))
    return fail(res, 400, "Username must be 3-20 characters, password at least 8, and a valid wallet address");
  try {
    db.prepare("INSERT INTO users(username,password,wallet) VALUES(?,?,?)")
      .run(username, bcrypt.hashSync(password, 10), ethers.getAddress(wallet));
  } catch { return fail(res, 409, "Username or wallet already exists"); }
  log(username, "register");
  res.status(201).json({ message: "Sign up successful. Please wait for admin approval." });
});

app.post("/api/login", (req, res) => {
  const { username, password } = req.body || {};
  const u = db.prepare("SELECT * FROM users WHERE username=?").get(String(username));
  if (!u || !bcrypt.compareSync(String(password), u.password)) return fail(res, 401, "Invalid username or password");
  log(u.username, "login");
  res.json({ token: jwt.sign({ id: u.id, username: u.username, role: u.role }, JWT_SECRET, { expiresIn: "2h" }), role: u.role });
});

app.get("/api/users", auth("admin"), (req, res) =>
  res.json(db.prepare("SELECT id,username,wallet,role,approved FROM users").all()));

app.post("/api/users/:id/approve", auth("admin"), async (req, res) => {
  const u = db.prepare("SELECT * FROM users WHERE id=? AND role='user'").get(Number(req.params.id));
  if (!u) return fail(res, 404, "User not found");
  const tx = await contract(true).register(u.wallet);
  await tx.wait();
  db.prepare("UPDATE users SET approved=1 WHERE id=?").run(u.id);
  log(req.user.username, "approve " + u.username);
  res.json({ tx: tx.hash });
});

// Smart meter reading (admin / IoT device)
app.post("/api/readings", auth("admin"), async (req, res) => {
  const { userId, generated, used } = req.body || {};
  const u = db.prepare("SELECT * FROM users WHERE id=? AND approved=1 AND role='user'").get(Number(userId));
  if (!u || !Number.isInteger(generated) || !Number.isInteger(used) || used < 0 || generated <= used || generated > 1000)
    return fail(res, 400, "Invalid reading");
  const surplus = generated - used;
  const tx = await contract(true).recordSurplus(u.wallet, surplus);
  await tx.wait();
  db.prepare("INSERT INTO readings(user_id,generated,used,surplus,tx) VALUES(?,?,?,?,?)").run(u.id, generated, used, surplus, tx.hash);
  log(req.user.username, `reading ${u.username} ${surplus}kWh`);
  res.status(201).json({ surplus, tx: tx.hash });
});

const readings = (user) => db.prepare(
  "SELECT r.*,u.username FROM readings r JOIN users u ON u.id=r.user_id WHERE ?='admin' OR u.id=? ORDER BY r.id DESC")
  .all(user.role, user.id);
app.get("/api/readings", auth(), (req, res) => res.json(readings(req.user)));
app.get("/api/readings.csv", auth(), (req, res) => {
  const rows = readings(req.user).map((r) => [r.username, r.generated, r.used, r.surplus, r.at, r.tx].join(","));
  res.type("text/csv").attachment("readings.csv").send(["user,generated,used,surplus,time,tx", ...rows].join("\n"));
});

// Blockchain history and verification
app.get("/api/transactions", auth(), async (req, res) => {
  const events = await contract().queryFilter("*", 0);
  res.json(events.map((e) => ({ event: e.fragment?.name, block: e.blockNumber, tx: e.transactionHash,
    data: e.args?.toArray().map(String) })).reverse());
});
app.get("/api/verify/:hash", auth(), async (req, res) => {
  if (!ethers.isHexString(req.params.hash, 32)) return fail(res, 400, "Invalid hash");
  const r = await provider.getTransactionReceipt(req.params.hash);
  if (!r) return fail(res, 404, "Transaction not found");
  res.json({ success: r.status === 1, block: r.blockNumber, from: r.from, to: r.to });
});

// External API: OpenWeatherMap -> solar estimate
app.get("/api/weather", auth(), async (req, res) => {
  const url = new URL("https://api.openweathermap.org/data/2.5/weather");
  url.search = new URLSearchParams({ q: process.env.CITY || "Larkana", units: "metric", appid: process.env.WEATHER_API_KEY || "" });
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return fail(res, 502, "Weather API error " + r.status);
    const w = await r.json();
    // simple estimate: 5 kW panel, ~5 sun hours, clouds reduce output
    res.json({ city: w.name, temp: w.main.temp, clouds: w.clouds.all,
      estimatedKWh: +(5 * 5 * (1 - 0.75 * w.clouds.all / 100)).toFixed(1) });
  } catch { fail(res, 502, "Weather service unreachable"); }
});

app.get("/api/logs", auth("admin"), (req, res) => res.json(db.prepare("SELECT * FROM logs ORDER BY id DESC LIMIT 100").all()));

app.use((err, req, res, next) => { console.error(err); fail(res, err.status || 500, err.shortMessage || "Server error"); });
app.listen(4000, () => console.log("Backend: http://localhost:4000"));
