const fs = require("fs");
const { ethers } = require("hardhat");

async function main() {
  const c = await (await ethers.getContractFactory("SolarTrading")).deploy();
  await c.waitForDeployment();
  const address = await c.getAddress();
  fs.writeFileSync("frontend/config.js", `const CONTRACT_ADDRESS = "${address}";\n`);
  console.log("Deployed:", address);
}
main().catch((e) => { console.error(e); process.exit(1); });
