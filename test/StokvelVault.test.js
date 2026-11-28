const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("StokvelVault", function () {
  const CONTRIBUTION = ethers.parseEther("1");
  const THRESHOLD = 2;
  const ROUND_DURATION = 7 * 24 * 60 * 60; // 7 days

  async function deployFixture(
    threshold = THRESHOLD,
    roundDuration = ROUND_DURATION
  ) {
    const [alice, bob, carol, outsider] = await ethers.getSigners();
    const members = [alice.address, bob.address, carol.address];

    const StokvelVault = await ethers.getContractFactory("StokvelVault");
    const vault = await StokvelVault.deploy(
      members,
      CONTRIBUTION,
      threshold,
      roundDuration
    );

    return { vault, alice, bob, carol, outsider, members };
  }

  describe("Deployment", function () {
    it("initializes members, rules, and initial round state", async function () {
      const { vault, alice, members } = await deployFixture();

      expect(await vault.memberCount()).to.equal(3);
      expect(await vault.getMembers()).to.deep.equal(members);
      expect(await vault.contributionAmount()).to.equal(CONTRIBUTION);
      expect(await vault.approvalThreshold()).to.equal(THRESHOLD);
      expect(await vault.roundDuration()).to.equal(ROUND_DURATION);
      expect(await vault.currentRound()).to.equal(0);
      expect(await vault.currentRecipient()).to.equal(alice.address);
      expect(await vault.isCycleComplete()).to.equal(false);
    });

    it("rejects invalid constructor arguments", async function () {
      const [alice, bob] = await ethers.getSigners();
      const StokvelVault = await ethers.getContractFactory("StokvelVault");

      await expect(
        StokvelVault.deploy([alice.address], CONTRIBUTION, 1, ROUND_DURATION)
      ).to.be.revertedWith("Need at least 2 members");

      await expect(
        StokvelVault.deploy(
          [alice.address, bob.address],
          0,
          1,
          ROUND_DURATION
        )
      ).to.be.revertedWith("Amount must be above zero");

      await expect(
        StokvelVault.deploy(
          [alice.address, bob.address],
          CONTRIBUTION,
          0,
          ROUND_DURATION
        )
      ).to.be.revertedWith("Bad approval threshold");

      await expect(
        StokvelVault.deploy(
          [alice.address, bob.address],
          CONTRIBUTION,
          3,
          ROUND_DURATION
        )
      ).to.be.revertedWith("Bad approval threshold");

      await expect(
        StokvelVault.deploy(
          [alice.address, ethers.ZeroAddress],
          CONTRIBUTION,
          1,
          ROUND_DURATION
        )
      ).to.be.revertedWith("Zero address");

      await expect(
        StokvelVault.deploy(
          [alice.address, alice.address],
          CONTRIBUTION,
          1,
          ROUND_DURATION
        )
      ).to.be.revertedWith("Duplicate member");
    });
  });

  describe("Contributions & Approvals", function () {
    it("accepts exact contributions from members once per round", async function () {
      const { vault, alice, outsider } = await deployFixture();

      await expect(
        vault.connect(outsider).contribute({ value: CONTRIBUTION })
      ).to.be.revertedWith("Not a member");

      await expect(
        vault.connect(alice).contribute({ value: ethers.parseEther("0.5") })
      ).to.be.revertedWith("Wrong amount");

      await expect(vault.connect(alice).contribute({ value: CONTRIBUTION }))
        .to.emit(vault, "Contributed")
        .withArgs(0, alice.address, CONTRIBUTION);

      await expect(
        vault.connect(alice).contribute({ value: CONTRIBUTION })
      ).to.be.revertedWith("Already paid this round");

      expect(await vault.paidCount(0)).to.equal(1);
      expect(await vault.totalContributed(alice.address)).to.equal(CONTRIBUTION);
      expect(await vault.vaultBalance()).to.equal(CONTRIBUTION);
    });

    it("enforces paid-before-approve and non-recipient approval when threshold < memberCount", async function () {
      const { vault, alice, bob } = await deployFixture();

      await expect(vault.connect(bob).approvePayout()).to.be.revertedWith(
        "Must contribute before approving"
      );

      await vault.connect(alice).contribute({ value: CONTRIBUTION });
      await expect(vault.connect(alice).approvePayout()).to.be.revertedWith(
        "Recipient cannot approve"
      );

      await vault.connect(bob).contribute({ value: CONTRIBUTION });
      await expect(vault.connect(bob).approvePayout())
        .to.emit(vault, "Approved")
        .withArgs(0, bob.address);

      await expect(vault.connect(bob).approvePayout()).to.be.revertedWith(
        "Already approved"
      );
    });

    it("allows recipient approval when approvalThreshold == memberCount", async function () {
      const [alice, bob] = await ethers.getSigners();
      const StokvelVault = await ethers.getContractFactory("StokvelVault");
      const vault = await StokvelVault.deploy(
        [alice.address, bob.address],
        CONTRIBUTION,
        2,
        ROUND_DURATION
      );

      await vault.connect(alice).contribute({ value: CONTRIBUTION });
      await vault.connect(bob).contribute({ value: CONTRIBUTION });

      await expect(vault.connect(alice).approvePayout()).to.emit(
        vault,
        "Approved"
      );
      await expect(vault.connect(bob).approvePayout()).to.emit(
        vault,
        "Approved"
      );
    });
  });

  describe("Payouts & Full Cycle", function () {
    it("runs a complete 3-round cycle and marks cycle complete", async function () {
      const { vault, alice, bob, carol } = await deployFixture();
      const members = [alice, bob, carol];
      const expectedPot = CONTRIBUTION * 3n;

      for (let round = 0; round < members.length; round++) {
        const recipient = members[round];
        const approvers = members.filter((_, idx) => idx !== round);

        for (const m of members) {
          await vault.connect(m).contribute({ value: CONTRIBUTION });
        }

        await expect(vault.releasePayout()).to.be.revertedWith(
          "Not enough approvals"
        );

        for (const approver of approvers) {
          await vault.connect(approver).approvePayout();
        }

        await expect(vault.releasePayout())
          .to.emit(vault, "PayoutReleased")
          .withArgs(round, recipient.address, expectedPot);

        expect(await vault.pendingPayout(recipient.address)).to.equal(
          expectedPot
        );

        await expect(vault.connect(recipient).withdraw())
          .to.emit(vault, "Withdrawn")
          .withArgs(recipient.address, expectedPot);

        expect(await vault.pendingPayout(recipient.address)).to.equal(0);
      }

      expect(await vault.isCycleComplete()).to.equal(true);
      expect(await vault.vaultBalance()).to.equal(0);
      await expect(vault.currentRecipient()).to.be.revertedWith("Cycle complete");
      await expect(
        vault.connect(alice).contribute({ value: CONTRIBUTION })
      ).to.be.revertedWith("Cycle complete");
    });

    it("reverts releasePayout if not everyone has paid", async function () {
      const { vault, alice, bob } = await deployFixture(1, ROUND_DURATION);
      await vault.connect(alice).contribute({ value: CONTRIBUTION });
      await vault.connect(bob).contribute({ value: CONTRIBUTION });
      await vault.connect(bob).approvePayout();

      await expect(vault.releasePayout()).to.be.revertedWith(
        "Not everyone has paid"
      );
    });

    it("reverts withdraw when caller has nothing to withdraw", async function () {
      const { vault, alice } = await deployFixture();
      await expect(vault.connect(alice).withdraw()).to.be.revertedWith(
        "Nothing to withdraw"
      );
    });
  });

  describe("Round Deadline & Refunds", function () {
    it("allows contributors to claim a refund and withdraw after deadline", async function () {
      const { vault, alice, bob } = await deployFixture();

      await vault.connect(alice).contribute({ value: CONTRIBUTION });
      await vault.connect(bob).contribute({ value: CONTRIBUTION });
      await vault.connect(bob).approvePayout();

      await expect(vault.connect(bob).claimRefund()).to.be.revertedWith(
        "Round still active"
      );

      await time.increase(ROUND_DURATION + 1);

      await expect(vault.connect(bob).claimRefund())
        .to.emit(vault, "RefundClaimed")
        .withArgs(0, bob.address, CONTRIBUTION);

      expect(await vault.paidCount(0)).to.equal(1);
      expect(await vault.approvalCount(0)).to.equal(0);
      expect(await vault.totalContributed(bob.address)).to.equal(0);
      expect(await vault.pendingPayout(bob.address)).to.equal(CONTRIBUTION);

      await expect(vault.connect(bob).withdraw())
        .to.emit(vault, "Withdrawn")
        .withArgs(bob.address, CONTRIBUTION);
    });

    it("reverts claimRefund when roundDuration is 0", async function () {
      const { vault, alice } = await deployFixture(THRESHOLD, 0);
      await vault.connect(alice).contribute({ value: CONTRIBUTION });

      await expect(vault.connect(alice).claimRefund()).to.be.revertedWith(
        "No round deadline"
      );
    });
  });
});
