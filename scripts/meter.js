// Smart meter simulator (real project mein ESP32 + sensor)
const fs = require("fs");
const { ethers } = require("hardhat");

async function main() {
  const address = fs.readFileSync("frontend/config.js", "utf8").match(/0x[0-9a-fA-F]{40}/)[0];
  const [, seller, buyer] = await ethers.getSigners();
  const c = await ethers.getContractAt("SolarTrading", address);

  for (const u of [seller, buyer]) await (await c.register(u.address)).wait();

  for (let i = 1; i <= 5; i++) {
    const generated = 5 + Math.floor(Math.random() * 6);
    const used = 1 + Math.floor(Math.random() * 4);
    await (await c.recordSurplus(seller.address, generated - used)).wait();
    console.log(`Reading ${i}: generated ${generated}, used ${used}, surplus ${generated - used} kWh`);
  }
  console.log("Seller balance:", (await c.energy(seller.address)).toString(), "kWh");
}
main().catch((e) => { console.error(e); process.exit(1); });
