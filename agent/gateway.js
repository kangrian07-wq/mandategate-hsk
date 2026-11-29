import { ethers } from "ethers";
import { mandateDomain, MANDATE_TYPES } from "./config.js";

/**
 * Gateway — the HSP-style verification + settlement step.
 * Verifies a Payment Mandate the same way PaymentMandate.sol does on-chain
 * (EIP-712 signer recovery, terms-hash binding, expiry, replay), then either
 * records a dry-run settlement with the exact transaction it would send, or —
 * when a funded relayer key and a deployed contract are configured — executes
 * the payment on HSK Chain for real.
 */
export class Gateway {
  constructor({ chainId, contractAddress }) {
    this.chainId = chainId;
    this.contractAddress = contractAddress;
    this.settledHashes = new Set();
  }

  verify({ mandate, signature }, expectedTermsHash) {
    const steps = [];
    const recovered = ethers.verifyTypedData(
      mandateDomain(this.chainId, this.contractAddress),
      MANDATE_TYPES,
      mandate,
      signature
    );
    steps.push(["signature recovers to payer", recovered === mandate.payer]);
    steps.push(["terms hash matches published terms", mandate.termsHash === expectedTermsHash]);
    steps.push(["mandate not expired", BigInt(Math.floor(Date.now() / 1000)) <= mandate.expiry]);
    const mandateHash = ethers.TypedDataEncoder.hash(
      mandateDomain(this.chainId, this.contractAddress),
      MANDATE_TYPES,
      mandate
    );
    steps.push(["mandate not already settled (replay check)", !this.settledHashes.has(mandateHash)]);
    return { ok: steps.every(([, v]) => v), steps, mandateHash };
  }

  async settle({ mandate, signature }, expectedTermsHash, { relayer = null } = {}) {
    const { ok, steps, mandateHash } = this.verify({ mandate, signature }, expectedTermsHash);
    if (!ok) return { ok: false, steps, mandateHash };

    this.settledHashes.add(mandateHash);

    if (!relayer) {
      // Dry-run: produce the exact calldata the on-chain settle() call carries.
      const iface = new ethers.Interface([
        "function settle((address payer,address payee,address token,uint256 amount,uint256 nonce,uint256 expiry,bytes32 termsHash) m, bytes signature) payable returns (bytes32)",
      ]);
      const calldata = iface.encodeFunctionData("settle", [
        [mandate.payer, mandate.payee, mandate.token, mandate.amount, mandate.nonce, mandate.expiry, mandate.termsHash],
        signature,
      ]);
      return {
        ok: true,
        steps,
        mandateHash,
        mode: "dry-run",
        wouldSend: {
          to: this.contractAddress,
          chainId: this.chainId,
          value: mandate.token === ethers.ZeroAddress ? mandate.amount.toString() : "0",
          calldata,
        },
      };
    }

    const contract = new ethers.Contract(
      this.contractAddress,
      ["function settle((address,address,address,uint256,uint256,uint256,bytes32),bytes) payable returns (bytes32)"],
      relayer
    );
    const tx = await contract.settle(
      [mandate.payer, mandate.payee, mandate.token, mandate.amount, mandate.nonce, mandate.expiry, mandate.termsHash],
      signature,
      { value: mandate.token === ethers.ZeroAddress ? mandate.amount : 0n }
    );
    const receipt = await tx.wait();
    return { ok: true, steps, mandateHash, mode: "on-chain", txHash: receipt.hash };
  }
}
