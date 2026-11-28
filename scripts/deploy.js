const hre = require("hardhat");

async function main() {
  const [deployer] = await hre.ethers.getSigners();
  console.log("Deploying StokvelVault with account:", deployer.address);

  // Example starter parameters — replace with your actual member addresses before mainnet/testnet use.
  const members = [
    deployer.address,
    "0x000000000000000000000000000000000000dEaD",
    "0x0000000000000000000000000000000000000001",
  ];
  const contributionAmount = hre.ethers.parseEther("0.1"); // 0.1 AVAX per round
  const approvalThreshold = 2;
  const roundDuration = 7 * 24 * 60 * 60; // 7 days in seconds (0 = no deadline)

  const StokvelVault = await hre.ethers.getContractFactory("StokvelVault");
  const vault = await StokvelVault.deploy(
    members,
    contributionAmount,
    approvalThreshold,
    roundDuration
  );

  await vault.waitForDeployment();
  console.log("StokvelVault deployed to:", await vault.getAddress());
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
