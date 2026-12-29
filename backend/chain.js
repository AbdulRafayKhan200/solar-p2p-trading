const fs = require("fs");
const path = require("path");
const { ethers } = require("ethers");
const root = path.join(__dirname, "..");
const provider = new ethers.JsonRpcProvider("http://127.0.0.1:8545", 31337, { staticNetwork: true, cacheTimeout: -1 });

// read on each call so a redeploy is picked up
function contract(signed) {
  const address = fs.readFileSync(path.join(root, "frontend/config.js"), "utf8").match(/0x[0-9a-fA-F]{40}/)[0];
  const { abi } = JSON.parse(fs.readFileSync(path.join(root, "artifacts/contracts/SolarTrading.sol/SolarTrading.json")));
  return new ethers.Contract(address, abi, signed ? new ethers.Wallet(process.env.ORACLE_KEY, provider) : provider);
}
module.exports = { provider, contract };
