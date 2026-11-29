import { ethers } from "ethers";
import { NETWORKS } from "./config.js";
import { ServiceAgent } from "./serviceAgent.js";
import { PayerAgent } from "./payerAgent.js";
import { Gateway } from "./gateway.js";

/**
 * End-to-end A2A settlement demo on HSK Chain testnet parameters.
 * Default mode is a full dry-run: real EIP-712 signatures, real verification,
 * real settlement calldata — no funds move. Set HSK_DEPLOYED_CONTRACT and a
 * funded RELAYER_KEY to execute on testnet for real.
 *
 * Scenario: a research agent (payer) buys a market-data bundle from a data
 * agent (payee). A second, over-budget purchase is refused by policy.
 */
const net = NETWORKS.testnet;
// Placeholder until PaymentMandate is deployed on testnet (see docs/FUNDING.md);
// the EIP-712 domain binds to whatever address the contract lands at.
const CONTRACT = process.env.HSK_DEPLOYED_CONTRACT || "0x0000000000000000000000000000000000001337";

const payeeWallet = ethers.Wallet.createRandom();
const payerWallet = ethers.Wallet.createRandom();

const service = new ServiceAgent({
  name: "DataOracle-7",
  wallet: payeeWallet,
  service: "HSK ecosystem market-data bundle (JSON, 24h)",
  priceWei: ethers.parseEther("0.05"),
});

const payer = new PayerAgent({
  name: "ResearchAgent-KIRA",
  wallet: payerWallet,
  policy: {
    maxPerPayment: ethers.parseEther("0.10"),
    dailyCap: ethers.parseEther("0.25"),
    allowlist: new Set([payeeWallet.address.toLowerCase()]),
    maxTtlSeconds: 900,
  },
});

const gateway = new Gateway({ chainId: net.chainId, contractAddress: CONTRACT });

console.log(`== MandatePay A2A demo — ${net.name} (chainId ${net.chainId}) ==`);
console.log(`payee (service agent): ${payeeWallet.address}`);
console.log(`payer (buyer agent):   ${payerWallet.address}`);
console.log(`settlement contract:   ${CONTRACT}\n`);

// --- Job 1: within policy -> settles -------------------------------------
const job1 = service.issueTerms("job-001");
console.log(`[1] Terms published for ${job1.terms.jobId}: ${job1.terms.service}`);
console.log(`    amount: ${ethers.formatEther(job1.terms.amount)} ${net.nativeSymbol}, termsHash: ${job1.termsHash}`);

const signed1 = await payer.createMandate(job1, net.chainId, CONTRACT);
console.log(`[2] Payer signed Payment Mandate (nonce ${signed1.mandate.nonce}) under policy envelope.`);

const result1 = await gateway.settle(signed1, job1.termsHash);
for (const [label, ok] of result1.steps) console.log(`    verify: ${label} -> ${ok ? "PASS" : "FAIL"}`);
console.log(`[3] Settlement ${result1.ok ? "OK" : "FAILED"} (${result1.mode}), mandateHash: ${result1.mandateHash}`);
if (result1.wouldSend)
  console.log(`    would broadcast: settle() to ${result1.wouldSend.to} on chain ${result1.wouldSend.chainId}, value ${ethers.formatEther(result1.wouldSend.value)} ${net.nativeSymbol}`);

// --- Replay attack: same mandate twice -> refused -------------------------
const replay = await gateway.settle(signed1, job1.termsHash);
console.log(`[4] Replay of the same mandate -> ${replay.ok ? "SETTLED (BUG)" : "REFUSED (replay check)"}`);

// --- Job 2: over the per-payment cap -> refused before signing ------------
const pricey = new ServiceAgent({
  name: "DataOracle-7",
  wallet: payeeWallet,
  service: "Full order-book history export",
  priceWei: ethers.parseEther("0.50"),
});
try {
  await payer.createMandate(pricey.issueTerms("job-002"), net.chainId, CONTRACT);
  console.log(`[5] Over-cap purchase -> SIGNED (BUG)`);
} catch (e) {
  console.log(`[5] Over-cap purchase -> ${e.message}`);
}

console.log(`\nPayer spent today: ${ethers.formatEther(payer.spentToday)} ${net.nativeSymbol} of ${ethers.formatEther(payer.policy.dailyCap)} daily cap.`);
console.log("Demo complete. No funds moved (dry-run).");
