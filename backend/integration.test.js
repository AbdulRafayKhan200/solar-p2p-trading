// Run while blockchain, deploy and backend are running
const { test, after } = require("node:test");
const assert = require("node:assert");
const { ethers } = require("ethers");
const db = require("./db");

const name = "test_" + Date.now().toString().slice(-8);
const wallet = ethers.Wallet.createRandom().address;
let admin, user, id, txHash;

async function call(path, { token, body, method } = {}) {
  const r = await fetch("http://localhost:4000/api" + path, {
    method: method || (body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
    body: body && JSON.stringify(body),
  });
  const text = await r.text();
  return { status: r.status, text, data: r.headers.get("content-type")?.includes("json") ? JSON.parse(text) : null };
}

test("health check: blockchain is up", async () => assert.equal((await call("/health")).data.status, "ok"));
test("rejects request without login", async () => assert.equal((await call("/readings")).status, 401));
test("rejects invalid sign up", async () =>
  assert.equal((await call("/register", { body: { username: "a", password: "1", wallet: "x" } })).status, 400));
test("sign up and login", async () => {
  const body = { username: name, password: "password123", wallet };
  assert.equal((await call("/register", { body })).status, 201);
  user = (await call("/login", { body })).data.token;
  admin = (await call("/login", { body: { username: "admin", password: process.env.ADMIN_PASSWORD } })).data.token;
  assert.ok(user && admin);
});
test("role based access: user cannot open admin data", async () =>
  assert.equal((await call("/users", { token: user })).status, 403));
test("admin approves user on blockchain", async () => {
  id = (await call("/users", { token: admin })).data.find((u) => u.username === name).id;
  assert.equal((await call(`/users/${id}/approve`, { token: admin, method: "POST" })).status, 200);
});
test("meter reading creates a verified transaction", async () => {
  const r = await call("/readings", { token: admin, body: { userId: id, generated: 8, used: 3 } });
  assert.equal(r.data.surplus, 5);
  txHash = r.data.tx;
  assert.equal((await call("/verify/" + txHash, { token: user })).data.success, true);
});
test("history and CSV export include the reading", async () => {
  assert.ok((await call("/transactions", { token: user })).data.some((t) => t.tx === txHash));
  assert.ok((await call("/readings.csv", { token: user })).text.includes(txHash));
});
test("external weather API responds or fails safely", async () =>
  assert.ok([200, 502].includes((await call("/weather", { token: user })).status)));

after(() => {
  db.prepare("DELETE FROM readings WHERE user_id IN (SELECT id FROM users WHERE username=?)").run(name);
  db.prepare("DELETE FROM users WHERE username=?").run(name);
});
