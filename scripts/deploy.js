const { ethers } = require("hardhat");

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log("Deploying contracts with account:", deployer.address);

  // Deploy TokenA
  const TokenA = await ethers.getContractFactory("TokenA");
  const tokenA = await TokenA.deploy();
  await tokenA.waitForDeployment();
  const tokenAAddress = await tokenA.getAddress();
  console.log("TokenA deployed to:", tokenAAddress);

  // Deploy NFTB
  const NFTB = await ethers.getContractFactory("NFTB");
  const nftB = await NFTB.deploy();
  await nftB.waitForDeployment();
  const nftBAddress = await nftB.getAddress();
  console.log("NFTB deployed to:", nftBAddress);

  // Deploy Staking
  const Staking = await ethers.getContractFactory("Staking");
  const staking = await Staking.deploy(tokenAAddress, nftBAddress);
  await staking.waitForDeployment();
  const stakingAddress = await staking.getAddress();
  console.log("Staking deployed to:", stakingAddress);

  // Set staking contract in TokenA
  await tokenA.setStakingContract(stakingAddress);
  console.log("Staking contract set in TokenA");

  console.log("\n--- Deployment Summary ---");
  console.log("TokenA:", tokenAAddress);
  console.log("NFTB:", nftBAddress);
  console.log("Staking:", stakingAddress);
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
