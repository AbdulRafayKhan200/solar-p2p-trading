# Blockchain based P2P Solar Energy Trading

Prosumers sell surplus solar energy directly to other users. A smart contract keeps the energy balance and settles payments in ETH.

**Stack:** Solidity, Hardhat, Ethers.js, Node.js, Express, SQLite, React, Recharts, MetaMask, OpenWeatherMap API.

## Run locally (Node.js 22)
1. Root: `npm install`, then `npx hardhat node`
2. New terminal: `npx hardhat run scripts/deploy.js --network localhost`
3. `cd backend`, `npm install`, copy `.env.example` to `.env`, fill values, `npm start`
4. `cd dashboard`, `npm install`, `npm run dev`, open http://localhost:5173

## Tests
- Smart contract: `npx hardhat test` (3 tests)
- Integration: `cd backend && npm test` (9 tests; chain, deploy and backend must be running)

## Documentation
See [docs/DOCUMENTATION.md](docs/DOCUMENTATION.md).
