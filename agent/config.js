// HSK Chain network configuration (verified against docs.hskchain.net, 2026-11-29)
export const NETWORKS = {
  testnet: {
    name: "HSK Chain Testnet",
    chainId: 133,
    // https://testnet.hsk.xyz verified live (eth_chainId = 0x85) on 2026-11-29.
    // dRPC's free endpoint refuses HSK testnet; alt.technology endpoint was unreachable.
    rpcUrl: process.env.HSK_TESTNET_RPC || "https://testnet.hsk.xyz",
    explorer: "https://testnet.hashkeyscan.io",
    nativeSymbol: "tHSK",
  },
  mainnet: {
    name: "HSK Chain Mainnet",
    chainId: 177,
    rpcUrl: process.env.HSK_MAINNET_RPC || "https://mainnet.hsk.xyz",
    explorer: "https://hsk.blockscout.com",
    nativeSymbol: "HSK",
  },
};

// EIP-712 domain for PaymentMandate (must match contracts/PaymentMandate.sol)
export function mandateDomain(chainId, contractAddress) {
  return {
    name: "MandatePay",
    version: "1",
    chainId,
    verifyingContract: contractAddress,
  };
}

export const MANDATE_TYPES = {
  Mandate: [
    { name: "payer", type: "address" },
    { name: "payee", type: "address" },
    { name: "token", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "nonce", type: "uint256" },
    { name: "expiry", type: "uint256" },
    { name: "termsHash", type: "bytes32" },
  ],
};
