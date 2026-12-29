const fs = require("fs");
const hits = new Map();

module.exports = (req, res, next) => {
  res.set({ "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY", "Referrer-Policy": "no-referrer" });

  // brute force protection: 10 login/signup attempts per minute
  if (req.path === "/api/login" || req.path === "/api/register") {
    const now = Date.now();
    const list = (hits.get(req.ip) || []).filter((t) => now - t < 60000);
    if (list.length >= 10) return res.status(429).json({ error: "Too many attempts, try again in a minute" });
    hits.set(req.ip, [...list, now]);
  }

  const start = Date.now();
  res.on("finish", () => {
    const line = `${new Date().toISOString()} ${req.method} ${req.path} ${res.statusCode} ${Date.now() - start}ms`;
    console.log(line);
    fs.appendFile("server.log", line + "\n", () => {});
  });
  next();
};
