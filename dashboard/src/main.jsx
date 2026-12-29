import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Legend, CartesianGrid } from "recharts";
import { ethers } from "ethers";
import config from "../../frontend/config.js?raw";
import "./style.css";

const API = "http://localhost:4000/api";
const ADDRESS = config.match(/0x[0-9a-fA-F]{40}/)[0];
const ABI = [
  "function energy(address) view returns (uint256)",
  "function earnings(address) view returns (uint256)",
  "function offers(uint256) view returns (address seller,uint256 units,uint256 price,bool active)",
  "function offerCount() view returns (uint256)",
  "function createOffer(uint256,uint256)",
  "function buy(uint256,uint256) payable",
  "function cancel(uint256)",
  "function withdraw()",
];

async function api(path, token, body, method) {
  const r = await fetch(API + path, {
    method: method || (body ? "POST" : "GET"),
    headers: { "Content-Type": "application/json", ...(token && { Authorization: "Bearer " + token }) },
    body: body && JSON.stringify(body),
  });
  const data = await r.json();
  if (!r.ok) throw Object.assign(new Error(data.error), { status: r.status });
  return data;
}
const values = (e) => Object.fromEntries(new FormData(e.target));
const short = (a) => a.slice(0, 8) + "…";

function Login({ onLogin }) {
  const [isNew, setNew] = useState(false);
  const [msg, setMsg] = useState("");
  async function submit(e) {
    e.preventDefault();
    try {
      const d = await api(isNew ? "/register" : "/login", null, values(e));
      isNew ? setMsg(d.message) : onLogin(d);
    } catch (err) { setMsg(err.message); }
  }
  return (
    <form className="card login" onSubmit={submit}>
      <h1>☀ Solar P2P</h1>
      <input name="username" placeholder="Username" required />
      <input name="password" type="password" placeholder="Password" required />
      {isNew && <input name="wallet" placeholder="Wallet address (0x…)" required />}
      <button>{isNew ? "Sign Up" : "Login"}</button>
      <a onClick={() => { setNew(!isNew); setMsg(""); }}>{isNew ? "Already have an account? Login" : "Don’t have an account? Sign Up"}</a>
      <p>{msg}</p>
    </form>
  );
}

function App() {
  const [session, setSession] = useState(null);
  return session ? <Dashboard {...session} logout={() => setSession(null)} /> : <Login onLogin={setSession} />;
}

function Dashboard({ token, role, logout }) {
  const admin = role === "admin";
  const [d, setD] = useState({ readings: [], tx: [], users: [], logs: [] });
  const [weather, setWeather] = useState(null);
  const [toast, setToast] = useState("");
  const [search, setSearch] = useState("");
  const count = useRef(null);
  const [tab, setTab] = useState("Overview");
  const tabs = admin
    ? [["Overview", "📊"], ["Users", "👥"], ["Meter", "⚡"], ["History", "🧾"], ["Logs", "🛡"]]
    : [["Overview", "📊"], ["Market", "🛒"], ["History", "🧾"]];

  const load = useCallback(async () => {
    try {
      const [readings, tx, users, logs] = await Promise.all([
        api("/readings", token), api("/transactions", token),
        admin ? api("/users", token) : [], admin ? api("/logs", token) : [],
      ]);
      if (count.current !== null && tx.length > count.current) setToast("🔔 New blockchain event: " + tx[0].event);
      count.current = tx.length;
      setD({ readings, tx, users, logs });
    } catch (e) { e.status === 401 ? logout() : setToast(e.message); }
  }, [token]);

  useEffect(() => {
    load();
    api("/weather", token).then(setWeather).catch((e) => setWeather({ error: e.message }));
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  const run = async (fn) => {
    try { await fn(); setToast("✅ Done"); await load(); } catch (e) { setToast("❌ " + (e.reason || e.shortMessage || e.message)); }
  };

  async function download() {
    const r = await fetch(API + "/readings.csv", { headers: { Authorization: "Bearer " + token } });
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(await r.blob()), download: "readings.csv" });
    a.click();
  }

  const sum = (k) => d.readings.reduce((s, r) => s + r[k], 0);
  const chart = [...d.readings].reverse().slice(-12).map((r, i) => ({ name: "#" + (i + 1), Generated: r.generated, Used: r.used, Surplus: r.surplus }));
  const rows = d.tx.filter((t) => JSON.stringify(t).toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <div className="app">
      <aside>
        <b className="brand">☀ Solar P2P</b>
        <nav>{tabs.map(([t, icon]) => <button key={t} className={t === tab ? "on" : ""} onClick={() => setTab(t)}><span>{icon}</span>{t}</button>)}</nav>
        <button onClick={logout}>Logout</button>
      </aside>
      <main>
        <div className="title"><h1>{tab}</h1><span>{admin ? "Admin" : "User"}</span></div>
        {toast && <div className="toast" onClick={() => setToast("")}>{toast}</div>}
        {tab === "Overview" && <>
        <div className="stats">
          <div className="card">Generated<h2>{sum("generated")} kWh</h2></div>
          <div className="card">Surplus<h2>{sum("surplus")} kWh</h2></div>
          <div className="card">Blockchain events<h2>{d.tx.length}</h2></div>
          <div className="card">Weather
            {weather?.error ? <p>{weather.error}</p> : weather && <><h2>{weather.temp}°C {weather.city}</h2>Solar estimate: {weather.estimatedKWh} kWh/day</>}
          </div>
        </div>

        <section className="card">
          <h3>Energy analytics</h3>
          <ResponsiveContainer height={260}>
            <BarChart data={chart}><CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="name" /><YAxis /><Tooltip /><Legend />
              <Bar dataKey="Generated" fill="#ffb703" /><Bar dataKey="Used" fill="#8ecae6" /><Bar dataKey="Surplus" fill="#219653" />
            </BarChart>
          </ResponsiveContainer>
          <button onClick={download}>Export CSV</button>
        </section>
        </>}

        {admin ? (
          <>
            {tab === "Users" && <section className="card scroll"><h3>Users</h3>
              <table><tbody>{d.users.filter((u) => u.role === "user").map((u) => (
                <tr key={u.id}><td>{u.username}</td><td>{short(u.wallet)}</td>
                  <td><button onClick={() => run(() => api(`/users/${u.id}/approve`, token, undefined, "POST"))}>{u.approved ? "Re-approve" : "Approve"}</button></td></tr>
              ))}</tbody></table>
            </section>}
            {tab === "Meter" && <form className="card" onSubmit={(e) => { e.preventDefault(); const v = values(e);
              run(() => api("/readings", token, { userId: +v.userId, generated: +v.generated, used: +v.used })); }}>
              <h3>Smart meter reading</h3>
              <select name="userId">{d.users.filter((u) => u.approved && u.role === "user").map((u) => <option key={u.id} value={u.id}>{u.username}</option>)}</select>
              <input name="generated" type="number" placeholder="Generated kWh" required />
              <input name="used" type="number" placeholder="Used kWh" required />
              <button>Record on blockchain</button>
            </form>}
          </>
        ) : <div hidden={tab !== "Market"}><Market run={run} tick={d.tx.length} /></div>}

        {tab === "History" && <section className="card scroll"><h3>Transaction history</h3>
          <input placeholder="Search event, wallet, hash" value={search} onChange={(e) => setSearch(e.target.value)} />
          <table><tbody>{rows.map((t, i) => (
            <tr key={i}><td>{t.event}</td><td>Block {t.block}</td><td>{short(t.tx)}</td>
              <td><button onClick={() => run(async () => { const v = await api("/verify/" + t.tx, token); if (!v.success) throw new Error("Transaction failed"); })}>Verify</button></td></tr>
          ))}</tbody></table>
        </section>}

        {admin && tab === "Logs" && <section className="card scroll"><h3>Audit logs</h3>
          <table><tbody>{d.logs.slice(0, 15).map((l) => <tr key={l.id}><td>{l.actor}</td><td>{l.action}</td><td>{l.at}</td></tr>)}</tbody></table>
        </section>}
      </main>
      </div>
    </>
  );
}

function Market({ run, tick }) {
  const [w, setW] = useState(null);

  async function connect() {
    if (!window.ethereum) throw new Error("Please install MetaMask");
    await ethereum.request({ method: "wallet_addEthereumChain", params: [{ chainId: "0x7a69", chainName: "Hardhat Local",
      rpcUrls: ["http://127.0.0.1:8545"], nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 } }] });
    const signer = await new ethers.BrowserProvider(ethereum).getSigner();
    const c = new ethers.Contract(ADDRESS, ABI, signer);
    const account = await signer.getAddress();
    const offers = [];
    for (let i = 0; i < Number(await c.offerCount()); i++) {
      const o = await c.offers(i);
      if (o.active) offers.push({ id: i, seller: o.seller, units: o.units, price: o.price });
    }
    setW({ c, account, offers, energy: await c.energy(account), earnings: await c.earnings(account) });
  }
  useEffect(() => { if (w) connect().catch(() => {}); }, [tick]);
  useEffect(() => {
    const reset = () => setW(null);
    window.ethereum?.on("accountsChanged", reset);
    return () => window.ethereum?.removeListener("accountsChanged", reset);
  }, []);

  const tx = (send) => run(async () => { await (await send()).wait(); await connect(); });

  if (!w) return <section className="card"><h3>Energy market</h3><button onClick={() => run(connect)}>Connect MetaMask</button></section>;
  return (
    <section className="card scroll"><h3>Energy market</h3>
      <p>{short(w.account)} · {String(w.energy)} kWh · Earnings {ethers.formatEther(w.earnings)} ETH</p>
      <button onClick={() => tx(() => w.c.withdraw())}>Withdraw</button>
      <form onSubmit={(e) => { e.preventDefault(); const v = values(e); tx(() => w.c.createOffer(BigInt(v.units), ethers.parseEther(v.price))); }}>
        <input name="units" type="number" min="1" placeholder="kWh" required />
        <input name="price" type="number" step="0.0001" min="0.0001" placeholder="ETH per kWh" required />
        <button>List for sale</button>
      </form>
      <table><tbody>{w.offers.map((o) => (
        <tr key={o.id}><td>{short(o.seller)}</td><td>{String(o.units)} kWh</td><td>{ethers.formatEther(o.price)} ETH</td>
          <td>{o.seller === w.account
            ? <button onClick={() => tx(() => w.c.cancel(o.id))}>Cancel</button>
            : <form onSubmit={(e) => { e.preventDefault(); const q = BigInt(values(e).q); tx(() => w.c.buy(o.id, q, { value: q * o.price })); }}>
                <input name="q" type="number" min="1" max={String(o.units)} placeholder="Qty" required /><button>Buy</button></form>}</td></tr>
      ))}</tbody></table>
    </section>
  );
}

createRoot(document.getElementById("root")).render(<App />);
