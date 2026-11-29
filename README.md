# MandateGate — HSP-style A2A payment mandates on HSK Chain

Entry for the **HSK Chain Horizon Hackathon · Seoul** (DoraHacks),
**Track 2: Agent Payments & A2A Settlement**. Prize pool 12,000 USDT;
registration + submission close **3 Dec 2026, 13:00 KST**.

A service agent publishes payment terms → the paying agent turns them into
an EIP-712 **Payment Mandate** signed under a human-set policy envelope → an
HSP-style gateway verifies the mandate → settlement executes on-chain
through `PaymentMandate.sol`, leaving an auditable mandate hash behind.

## Run the demo

```bash
npm install
npm run demo        # full A2A flow, dry-run: real signatures, no funds move
```

The demo buys a data bundle (settles), tries to replay the same mandate
(refused), and tries an over-budget purchase (refused by policy before
signing).

## Layout

- `contracts/PaymentMandate.sol` — mandate registry + settlement (compiles
  with solc 0.8.28; artifact in `contracts/PaymentMandate.compiled.json`)
- `agent/` — `serviceAgent.js` (terms), `payerAgent.js` (policy + signing),
  `gateway.js` (verification + settlement), `demo.js`, `config.js`
  (HSK testnet chainId 133 / mainnet chainId 177)
- `docs/PROJECT_PAGE.md` — DoraHacks project page copy, ready to publish
- `docs/FUNDING.md` — what needs funds, when, and the exact mainnet blocker

## Networks

| | Testnet | Mainnet |
|---|---|---|
| Chain ID | 133 | 177 |
| RPC | https://testnet.hsk.xyz | https://mainnet.hsk.xyz |
| Explorer | https://testnet.hashkeyscan.io | https://hsk.blockscout.com |
| Gas token | tHSK (faucet) | HSK |

Status (2026-11-29): build complete through dry-run + compile. Remaining:
DoraHacks registration (browser step), GitHub repo (owner-created), testnet
deploy (needs a free faucet drip), demo video, submission. Mainnet funds
(~1 HSK) are only needed if demo-selected or winning — see docs/FUNDING.md.
