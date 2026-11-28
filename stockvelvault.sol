// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title StokvelVault (starter version)
/// @notice One contract = one stokvel group. Members take turns receiving the pot.
///         A payout is released only when (1) every member has paid this round and
///         (2) enough members have approved. TEST FUNDS ONLY (Avalanche Fuji).
contract StokvelVault {
    // ---------- Rules (fixed at creation, cannot be changed) ----------
    address[] public members;
    mapping(address => bool) public isMember;
    uint256 public immutable contributionAmount; // in wei (1 AVAX = 1e18 wei)
    uint256 public immutable approvalThreshold;  // approvals needed to release a payout
    uint256 public immutable roundDuration;      // seconds before a stalled round can be refunded (0 = no deadline)
    bytes32 public immutable rulesHash;          // fingerprint of the agreed rules

    // ---------- State ----------
    uint256 public currentRound; // 0-based; this round's recipient is members[currentRound]
    uint256 public roundDeadline; // timestamp after which payers can claim a refund if roundDuration > 0
    mapping(uint256 => mapping(address => bool)) public hasPaid;     // round => member => paid?
    mapping(uint256 => uint256) public paidCount;                    // round => number of payers
    mapping(uint256 => mapping(address => bool)) public hasApproved; // round => member => approved?
    mapping(uint256 => uint256) public approvalCount;                // round => number of approvals
    mapping(address => uint256) public totalContributed;             // member => lifetime contributions
    mapping(address => uint256) public pendingPayout;                // recipient => amount to withdraw

    // ---------- Events (your on-chain audit trail) ----------
    event MemberRegistered(address indexed member);
    event Contributed(uint256 indexed round, address indexed member, uint256 amount);
    event Approved(uint256 indexed round, address indexed member);
    event PayoutReleased(uint256 indexed round, address indexed recipient, uint256 amount);
    event RefundClaimed(uint256 indexed round, address indexed member, uint256 amount);
    event Withdrawn(address indexed recipient, uint256 amount);

    constructor(
        address[] memory _members,
        uint256 _contributionAmount,
        uint256 _approvalThreshold,
        uint256 _roundDuration
    ) {
        require(_members.length >= 2, "Need at least 2 members");
        require(_contributionAmount > 0, "Amount must be above zero");
        require(
            _approvalThreshold > 0 && _approvalThreshold <= _members.length,
            "Bad approval threshold"
        );

        for (uint256 i = 0; i < _members.length; i++) {
            address m = _members[i];
            require(m != address(0), "Zero address");
            require(!isMember[m], "Duplicate member");
            isMember[m] = true;
            members.push(m);
            emit MemberRegistered(m);
        }

        contributionAmount = _contributionAmount;
        approvalThreshold = _approvalThreshold;
        roundDuration = _roundDuration;
        if (_roundDuration > 0) {
            roundDeadline = block.timestamp + _roundDuration;
        }
        rulesHash = keccak256(
            abi.encode(_members, _contributionAmount, _approvalThreshold, _roundDuration)
        );
    }

    // ---------- Modifiers ----------
    modifier onlyMember() {
        require(isMember[msg.sender], "Not a member");
        _;
    }

    modifier cycleActive() {
        require(currentRound < members.length, "Cycle complete");
        _;
    }

    // ---------- Core actions ----------

    /// @notice Pay your contribution for the current round (exact amount, once per round).
    function contribute() external payable onlyMember cycleActive {
        require(msg.value == contributionAmount, "Wrong amount");
        require(!hasPaid[currentRound][msg.sender], "Already paid this round");

        hasPaid[currentRound][msg.sender] = true;
        paidCount[currentRound] += 1;
        totalContributed[msg.sender] += msg.value;

        emit Contributed(currentRound, msg.sender, msg.value);
    }

    /// @notice Approve releasing this round's pot to the current recipient.
    function approvePayout() external onlyMember cycleActive {
        require(hasPaid[currentRound][msg.sender], "Must contribute before approving");
        if (approvalThreshold < members.length) {
            require(msg.sender != members[currentRound], "Recipient cannot approve");
        }
        require(!hasApproved[currentRound][msg.sender], "Already approved");

        hasApproved[currentRound][msg.sender] = true;
        approvalCount[currentRound] += 1;

        emit Approved(currentRound, msg.sender);
    }

    /// @notice Release the pot. Anyone can call it, but it only works if the rules are met.
    function releasePayout() external cycleActive {
        uint256 round = currentRound;
        require(paidCount[round] == members.length, "Not everyone has paid");
        require(approvalCount[round] >= approvalThreshold, "Not enough approvals");

        address recipient = members[round];
        uint256 pot = contributionAmount * members.length;

        currentRound = round + 1;          // update state first
        if (roundDuration > 0 && currentRound < members.length) {
            roundDeadline = block.timestamp + roundDuration;
        }
        pendingPayout[recipient] += pot;   // credit the recipient (they withdraw it themselves)

        emit PayoutReleased(round, recipient, pot);
    }

    /// @notice Claim a refund if the round deadline has passed without a payout release.
    function claimRefund() external onlyMember cycleActive {
        require(roundDuration > 0, "No round deadline");
        require(block.timestamp >= roundDeadline, "Round still active");

        uint256 round = currentRound;
        require(hasPaid[round][msg.sender], "Nothing contributed this round");

        hasPaid[round][msg.sender] = false;
        paidCount[round] -= 1;
        totalContributed[msg.sender] -= contributionAmount;

        if (hasApproved[round][msg.sender]) {
            hasApproved[round][msg.sender] = false;
            approvalCount[round] -= 1;
        }

        pendingPayout[msg.sender] += contributionAmount;

        emit RefundClaimed(round, msg.sender, contributionAmount);
    }

    /// @notice Recipients (or refunded members) collect their funds (pull payment = safer).
    function withdraw() external {
        uint256 amount = pendingPayout[msg.sender];
        require(amount > 0, "Nothing to withdraw");

        pendingPayout[msg.sender] = 0;     // zero the balance BEFORE sending
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "Transfer failed");

        emit Withdrawn(msg.sender, amount);
    }

    // ---------- Read-only helpers (handy for the demo) ----------
    function memberCount() external view returns (uint256) {
        return members.length;
    }

    function getMembers() external view returns (address[] memory) {
        return members;
    }

    function isCycleComplete() external view returns (bool) {
        return currentRound >= members.length;
    }

    function currentRecipient() external view cycleActive returns (address) {
        return members[currentRound];
    }

    function vaultBalance() external view returns (uint256) {
        return address(this).balance;
    }
}