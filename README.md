# StokvelVault

A decentralized stokvel smart contract built with Solidity. StokvelVault allows members of a savings group to contribute funds, approve payouts, and receive their turn of the collective savings pot transparently on the blockchain.

The contract is designed for testing on the **Avalanche Fuji Testnet**.

## Overview

Traditional stokvels rely on trust, manual record-keeping, and group coordination. StokvelVault uses blockchain technology to make contributions and payouts more transparent, traceable, and rule-based.

Each deployed contract represents one stokvel group. Members contribute a fixed amount during each round, and the designated recipient receives the accumulated pot once all contributions have been made and the required number of members have approved the payout.

## Features

- **Member Registration:** Registers stokvel members when the contract is deployed.
- **Fixed Contributions:** Every member contributes a predetermined amount per round.
- **Duplicate Payment Prevention:** Members cannot contribute more than once in the same round.
- **Payout Approvals:** Members approve the release of funds.
- **Approval Threshold:** A payout requires a predefined minimum number of approvals.
- **Rotational Payouts:** Members receive the savings pot in registration order.
- **Secure Withdrawals:** Recipients withdraw their payouts themselves using a pull-payment mechanism.
- **Event Logging:** Important activities are recorded through blockchain events.
- **Immutable Rules:** The contribution amount, approval threshold, and rules fingerprint cannot be changed after deployment.

## How It Works

1. **Create a Stokvel:** Deploy the contract with the member addresses, contribution amount, and approval threshold.
2. **Contribute:** Every registered member sends the required contribution for the current round.
3. **Approve:** Members approve the release of the payout.
4. **Release Payout:** Once everyone has contributed and the approval threshold has been reached, anyone can call `releasePayout()`.
5. **Withdraw:** The designated recipient calls `withdraw()` to collect the payout.
6. **Next Round:** The contract automatically advances to the next member.

This process continues until every registered member has received their turn.

## Smart Contract Rules

| Rule | Description |
|---|---|
| Minimum members | 2 |
| Contribution amount | Fixed at deployment |
| Contribution frequency | Once per member per round |
| Payout eligibility | All members must contribute |
| Approval requirement | Configurable at deployment |
| Recipient order | Registration order |
| Withdrawal | Recipient initiates withdrawal |
| Contract lifecycle | Ends after every member receives one payout |

## Smart Contract Functions

### Core Functions

| Function | Description |
|---|---|
| `contribute()` | Allows a registered member to contribute to the current round. |
| `approvePayout()` | Allows a registered member to approve the current payout. |
| `releasePayout()` | Releases the pot once all contributions and required approvals are received. |
| `withdraw()` | Allows a recipient to withdraw their released payout. |

### Read-Only Functions

| Function | Description |
|---|---|
| `memberCount()` | Returns the total number of registered members. |
| `currentRecipient()` | Returns the address of the current payout recipient. |
| `vaultBalance()` | Returns the contract's current balance. |

### Events

The contract emits events to maintain an on-chain activity record.

- `MemberRegistered`
- `Contributed`
- `Approved`
- `PayoutReleased`
- `Withdrawn`

## Technology Stack

- **Solidity:** Smart contract development.
- **Avalanche Fuji:** Testnet deployment environment.
- **EVM:** Execution environment for the smart contract.
- **Ethereum-compatible wallets:** For interacting with the contract.

## Deployment Parameters

The constructor accepts three parameters:

```solidity
constructor(
    address[] memory _members,
    uint256 _contributionAmountAvax,
    uint256 _approvalThreshold
)
```

Example:

```solidity
_members = [
    0xMemberAddress1,
    0xMemberAddress2,
    0xMemberAddress3
];

_contributionAmountAvax = 1;

_approvalThreshold = 2;
```

In this example:
- Three members participate.
- Each member contributes 1 AVAX per round.
- At least two members must approve each payout.
- The recipient receives a total of 3 AVAX per round.

## Security Considerations

StokvelVault incorporates several safeguards:

- Only registered members can contribute or approve payouts.
- Contributions must match the exact required amount.
- Duplicate contributions and approvals are prevented.
- Payouts cannot be released before all members have contributed.
- The contract updates its state before processing withdrawals.
- Failed withdrawals revert the transaction.
- Contract rules are immutable after deployment.

**Important:** This is a starter implementation intended for demonstration and testing. It has not been independently audited and should not be used to manage real funds.

## Network

**Avalanche Fuji Testnet**

This project uses test AVAX only. Testnet funds have no real monetary value.

## Future Improvements

Potential improvements include:

- Allowing multiple payout cycles.
- Adding member removal and group management mechanisms.
- Introducing configurable contribution schedules.
- Adding missed-payment handling.
- Implementing dispute resolution.
- Integrating a frontend dashboard for members.
- Adding automated notifications and transaction history.

## License

This project is licensed under the MIT License.
