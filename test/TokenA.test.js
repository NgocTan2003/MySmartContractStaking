const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("TokenA", function () {
  let tokenA, owner, user1;
  const MAX_SUPPLY = ethers.parseEther("500000000");
  const MAX_FAUCET = ethers.parseEther("3000000");

  beforeEach(async function () {
    [owner, user1] = await ethers.getSigners();
    const TokenA = await ethers.getContractFactory("TokenA");
    tokenA = await TokenA.deploy();
    await tokenA.waitForDeployment();
  });

  describe("Deployment", function () {
    it("Should mint MAX_SUPPLY to contract itself", async function () {
      const balance = await tokenA.balanceOf(await tokenA.getAddress());
      console.log("      Contract balance:", ethers.formatEther(balance), "TKA");
      console.log("      Expected:        ", ethers.formatEther(MAX_SUPPLY), "TKA");
      expect(balance).to.equal(MAX_SUPPLY);
    });

    it("Should set correct name and symbol", async function () {
      const name = await tokenA.name();
      const symbol = await tokenA.symbol();
      console.log("      Name:", name, "| Symbol:", symbol);
      expect(name).to.equal("Token A");
      expect(symbol).to.equal("TKA");
    });

    it("Should set deployer as owner", async function () {
      const contractOwner = await tokenA.owner();
      console.log("      Owner:    ", contractOwner);
      console.log("      Deployer: ", owner.address);
      expect(contractOwner).to.equal(owner.address);
    });
  });

  describe("Faucet", function () {
    it("Should transfer tokens to caller", async function () {
      const amount = ethers.parseEther("1000");
      await tokenA.connect(user1).faucet(amount);
      const balance = await tokenA.balanceOf(user1.address);
      console.log("      Faucet amount:", ethers.formatEther(amount), "TKA");
      console.log("      User balance: ", ethers.formatEther(balance), "TKA");
      expect(balance).to.equal(amount);
    });

    it("Should revert if amount exceeds MAX_FAUCET_AMOUNT", async function () {
      const tooMuch = MAX_FAUCET + 1n;
      console.log("      Trying to faucet:", ethers.formatEther(tooMuch), "TKA");
      console.log("      Max allowed:     ", ethers.formatEther(MAX_FAUCET), "TKA");
      console.log("      Expected: REVERT with 'Faucet: Amount exceed the allowable limit'");
      await expect(tokenA.connect(user1).faucet(tooMuch))
        .to.be.revertedWith("Faucet: Amount exceed the allowable limit");
    });

    it("Should allow faucet up to MAX_FAUCET_AMOUNT", async function () {
      await tokenA.connect(user1).faucet(MAX_FAUCET);
      const balance = await tokenA.balanceOf(user1.address);
      console.log("      Faucet max:", ethers.formatEther(MAX_FAUCET), "TKA");
      console.log("      User balance:", ethers.formatEther(balance), "TKA");
      expect(balance).to.equal(MAX_FAUCET);
    });
  });

  describe("setStakingContract", function () {
    it("Should set staking contract address", async function () {
      await tokenA.setStakingContract(user1.address);
      const stakingAddr = await tokenA._stakingContract();
      console.log("      Set address:", user1.address);
      console.log("      Got address:", stakingAddr);
      expect(stakingAddr).to.equal(user1.address);
    });

    it("Should revert if called by non-owner", async function () {
      console.log("      Caller:", user1.address, "(not owner)");
      console.log("      Expected: REVERT with OwnableUnauthorizedAccount");
      await expect(tokenA.connect(user1).setStakingContract(user1.address))
        .to.be.revertedWithCustomError(tokenA, "OwnableUnauthorizedAccount");
    });
  });

  describe("transferReward", function () {
    it("Should revert if caller is not staking contract", async function () {
      console.log("      Caller:", user1.address, "(not staking contract)");
      console.log("      Expected: REVERT with 'Can't withdraw rewards from other contracts'");
      await expect(tokenA.connect(user1).transferReward(user1.address, 100))
        .to.be.revertedWith("Can't withdraw rewards from other contracts");
    });

    it("Should transfer reward when called by staking contract", async function () {
      await tokenA.setStakingContract(owner.address);
      const amount = ethers.parseEther("1000");
      await tokenA.transferReward(user1.address, amount);
      const balance = await tokenA.balanceOf(user1.address);
      console.log("      Reward amount:", ethers.formatEther(amount), "TKA");
      console.log("      User balance: ", ethers.formatEther(balance), "TKA");
      expect(balance).to.equal(amount);
    });
  });

  describe("getContractBalance", function () {
    it("Should return contract balance", async function () {
      const balance = await tokenA.getContractBalance();
      console.log("      Contract balance:", ethers.formatEther(balance), "TKA");
      expect(balance).to.equal(MAX_SUPPLY);
    });
  });
});
