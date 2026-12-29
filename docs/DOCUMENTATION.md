# Project Documentation

## 1. Problem and solution
Solar owners get little value for surplus units and depend on a central party for records. This system lets them trade directly, with tamper-evident blockchain records.

## 2. System architecture
```mermaid
flowchart LR
  U[Admin / Prosumer] --> F[React Dashboard]
  F -->|REST + JWT| B[Express Backend]
  F -->|MetaMask: list, buy, withdraw| C[SolarTrading Contract]
  B -->|register, recordSurplus| C
  B --> D[(SQLite)]
  B --> W[OpenWeatherMap API]
```

## 3. Trading workflow
```mermaid
sequenceDiagram
  participant S as Seller
  participant A as Admin
  participant B as Backend
  participant C as Contract
  participant Y as Buyer
  S->>B: Sign up with wallet
  A->>B: Approve user
  B->>C: register(wallet)
  A->>B: Meter reading
  B->>C: recordSurplus(wallet, kWh)
  S->>C: createOffer(units, price)
  Y->>C: buy(id, units) + ETH
  S->>C: withdraw()
```

## 4. Database schema
```mermaid
erDiagram
  users ||--o{ readings : has
  users {
    int id PK
    text username
    text password "bcrypt hash"
    text wallet
    text role
    int approved
  }
  readings {
    int id PK
    int user_id FK
    int generated
    int used
    int surplus
    text tx
    text at
  }
  logs {
    int id PK
    text actor
    text action
    text at
  }
```

## 5. REST API (base: http://localhost:4000/api)
| Method | Path | Access | Purpose |
|---|---|---|---|
| GET | /health | Public | Server and chain status |
| POST | /register | Public | `{username, password, wallet}` |
| POST | /login | Public | `{username, password}`, returns JWT (2 h) |
| GET | /users | Admin | List users |
| POST | /users/:id/approve | Admin | Register wallet on chain |
| POST | /readings | Admin | `{userId, generated, used}` |
| GET | /readings | User/Admin | Own readings (admin: all) |
| GET | /readings.csv | User/Admin | CSV export |
| GET | /transactions | User/Admin | Contract events |
| GET | /verify/:hash | User/Admin | Verify a transaction |
| GET | /weather | User/Admin | Weather and solar estimate |
| GET | /logs | Admin | Audit logs |

Header: `Authorization: Bearer <token>`. Errors: `{ "error": "message" }` with 400, 401, 403, 404, 409, 429, 500 or 502.

## 6. Smart contract: SolarTrading
| Function | Caller | Effect |
|---|---|---|
| register | Oracle | Allows a wallet |
| recordSurplus | Oracle | Adds energy |
| createOffer | Holder | Locks units for sale |
| buy (payable) | Registered buyer | Transfers units, credits seller |
| cancel | Seller | Returns unsold units |
| withdraw | Seller | Sends earnings |

Deployment: local Hardhat network (chain id 31337); the address is written to `frontend/config.js`.

## 7. Security
bcrypt password hashing, JWT, role-based access, input validation, login rate limit, security headers, restricted CORS, pull-payment withdrawal, secrets in `.env`.

## 8. Limitations and future work
The smart meter is simulated and the oracle must be trusted. Electricity still flows through the grid. The chain is local, so it resets on restart. Future: ESP32 meter, testnet deployment, dynamic pricing.
