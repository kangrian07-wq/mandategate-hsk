// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// @title PaymentMandate — A2A settlement registry for agent payment mandates
/// @notice Implements the HSP-style flow required by the HSK Chain Horizon
///         "Agent Payments & A2A Settlement" track:
///         1. A receiving (service) agent publishes payment terms.
///         2. The paying agent turns those terms into a Payment Mandate and
///            signs it with its wallet (EIP-712).
///         3. A gateway verifies the mandate (signer, terms hash, expiry,
///            replay) and executes the on-chain payment through this contract.
///         The mandate hash becomes an auditable, on-chain settlement record.
contract PaymentMandate {
    struct Mandate {
        address payer;      // agent wallet that pays
        address payee;      // agent wallet that receives
        address token;      // ERC-20 token, or address(0) for native HSK
        uint256 amount;     // amount in token base units
        uint256 nonce;      // per-payer replay nonce
        uint256 expiry;     // unix timestamp after which the mandate is void
        bytes32 termsHash;  // keccak256 of the off-chain payment terms document
    }

    bytes32 public constant MANDATE_TYPEHASH = keccak256(
        "Mandate(address payer,address payee,address token,uint256 amount,uint256 nonce,uint256 expiry,bytes32 termsHash)"
    );

    string public constant NAME = "MandatePay";
    string public constant VERSION = "1";

    mapping(bytes32 => bool) public settled;   // mandateHash => settled
    mapping(bytes32 => bool) public cancelled; // mandateHash => cancelled

    event MandateSettled(
        bytes32 indexed mandateHash,
        address indexed payer,
        address indexed payee,
        address token,
        uint256 amount,
        bytes32 termsHash
    );
    event MandateCancelled(bytes32 indexed mandateHash, address indexed payer);

    function domainSeparator() public view returns (bytes32) {
        return keccak256(
            abi.encode(
                keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"),
                keccak256(bytes(NAME)),
                keccak256(bytes(VERSION)),
                block.chainid,
                address(this)
            )
        );
    }

    function hashMandate(Mandate calldata m) public pure returns (bytes32) {
        return keccak256(
            abi.encode(
                MANDATE_TYPEHASH,
                m.payer,
                m.payee,
                m.token,
                m.amount,
                m.nonce,
                m.expiry,
                m.termsHash
            )
        );
    }

    function digest(Mandate calldata m) public view returns (bytes32) {
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator(), hashMandate(m)));
    }

    /// @notice Gateway entry point: verify the payer's EIP-712 signature over
    ///         the mandate, then execute the payment atomically.
    function settle(Mandate calldata m, bytes calldata signature) external payable returns (bytes32 mandateHash) {
        mandateHash = hashMandate(m);
        require(!settled[mandateHash], "already settled");
        require(!cancelled[mandateHash], "mandate cancelled");
        require(block.timestamp <= m.expiry, "mandate expired");

        address signer = recover(digest(m), signature);
        require(signer == m.payer, "bad signature");

        settled[mandateHash] = true;

        if (m.token == address(0)) {
            require(msg.value == m.amount, "native amount mismatch");
            (bool ok, ) = m.payee.call{value: m.amount}("");
            require(ok, "native transfer failed");
        } else {
            require(msg.value == 0, "unexpected native value");
            require(
                IERC20(m.token).transferFrom(m.payer, m.payee, m.amount),
                "token transfer failed"
            );
        }

        emit MandateSettled(mandateHash, m.payer, m.payee, m.token, m.amount, m.termsHash);
    }

    /// @notice Payer can void a mandate before it settles.
    function cancel(Mandate calldata m) external {
        require(msg.sender == m.payer, "only payer");
        bytes32 mandateHash = hashMandate(m);
        require(!settled[mandateHash], "already settled");
        cancelled[mandateHash] = true;
        emit MandateCancelled(mandateHash, m.payer);
    }

    function recover(bytes32 d, bytes calldata sig) internal pure returns (address) {
        require(sig.length == 65, "bad sig length");
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(sig.offset)
            s := calldataload(add(sig.offset, 32))
            v := byte(0, calldataload(add(sig.offset, 64)))
        }
        return ecrecover(d, v, r, s);
    }
}

interface IERC20 {
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}
