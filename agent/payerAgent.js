import { ethers } from "ethers";
import { mandateDomain, MANDATE_TYPES } from "./config.js";

/**
 * PayerAgent — the paying agent. This is where the "mandate" idea earns its
 * keep: the agent may only pay inside a human-set policy envelope (per-payment
 * cap, daily cap, payee allowlist, mandate lifetime). Anything outside the
 * envelope is refused *before* a signature exists — the same authorization
 * problem HSP's Mandate mechanism is designed to solve for agent payments.
 */
export class PayerAgent {
  constructor({ name, wallet, policy }) {
    this.name = name;
    this.wallet = wallet;
    this.policy = policy; // { maxPerPayment: BigInt, dailyCap: BigInt, allowlist: Set<string>, maxTtlSeconds }
    this.nonce = 0n;
    this.spentToday = 0n;
  }

  checkPolicy(terms) {
    const amount = BigInt(terms.amount);
    if (amount > this.policy.maxPerPayment)
      return `refused: amount ${amount} exceeds per-payment cap ${this.policy.maxPerPayment}`;
    if (this.spentToday + amount > this.policy.dailyCap)
      return `refused: would exceed daily cap ${this.policy.dailyCap}`;
    if (!this.policy.allowlist.has(terms.payee.toLowerCase()))
      return `refused: payee ${terms.payee} not in allowlist`;
    if (terms.expiresAt - terms.issuedAt > this.policy.maxTtlSeconds)
      return `refused: terms lifetime exceeds policy max ${this.policy.maxTtlSeconds}s`;
    return null; // ok
  }

  /** Turn accepted terms into a signed EIP-712 Payment Mandate. */
  async createMandate({ terms, termsHash }, chainId, contractAddress) {
    const refusal = this.checkPolicy(terms);
    if (refusal) throw new Error(refusal);

    const mandate = {
      payer: this.wallet.address,
      payee: terms.payee,
      token: terms.token,
      amount: BigInt(terms.amount),
      nonce: this.nonce++,
      expiry: BigInt(terms.expiresAt),
      termsHash,
    };
    const signature = await this.wallet.signTypedData(
      mandateDomain(chainId, contractAddress),
      MANDATE_TYPES,
      mandate
    );
    this.spentToday += mandate.amount;
    return { mandate, signature };
  }
}
