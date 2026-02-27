const { expect } = require("chai");
const { ethers } = require("hardhat");
const { time } = require("@nomicfoundation/hardhat-network-helpers");

describe("Staking", function () {
  let tokenA, nftB, staking;
  let owner, user1, user2;
  const FAUCET_AMOUNT = ethers.parseEther("3000000");
  const DEPOSIT_AMOUNT = ethers.parseEther("100000");
  const NFT_PREREQUISITE = ethers.parseEther("1000000");

  beforeEach(async function () {
    [owner, user1, user2] = await ethers.getSigners();

    const TokenA = await ethers.getContractFactory("TokenA");
    tokenA = await TokenA.deploy();
    await tokenA.waitForDeployment();

    const NFTB = await ethers.getContractFactory("NFTB");
    nftB = await NFTB.deploy();
    await nftB.waitForDeployment();

    const Staking = await ethers.getContractFactory("Staking");
    staking = await Staking.deploy(
      await tokenA.getAddress(),
      await nftB.getAddress()
    );
    await staking.waitForDeployment();

    await tokenA.setStakingContract(await staking.getAddress());
    await tokenA.connect(user1).faucet(FAUCET_AMOUNT);
    await tokenA.connect(user1).approve(await staking.getAddress(), ethers.MaxUint256);
  });

  describe("Deposit", function () {
    it("Should deposit tokens successfully", async function () {
      await staking.connect(user1).deposit(DEPOSIT_AMOUNT);
      const stake = await staking.stakes(user1.address);
      console.log("      Deposited:", ethers.formatEther(DEPOSIT_AMOUNT), "TKA");
      console.log("      Stake amount:", ethers.formatEther(stake.amount), "TKA");
      console.log("      Total staked:", ethers.formatEther(stake.totalStakedAmount), "TKA");
      expect(stake.amount).to.equal(DEPOSIT_AMOUNT);
      expect(stake.totalStakedAmount).to.equal(DEPOSIT_AMOUNT);
    });

    it("Should emit Deposited event", async function () {
      console.log("      Depositing:", ethers.formatEther(DEPOSIT_AMOUNT), "TKA");
      console.log("      Expected event: Deposited(user1,", ethers.formatEther(DEPOSIT_AMOUNT), "TKA)");
      await expect(staking.connect(user1).deposit(DEPOSIT_AMOUNT))
        .to.emit(staking, "Deposited")
        .withArgs(user1.address, DEPOSIT_AMOUNT);
    });

    it("Should revert if amount is 0", async function () {
      console.log("      Depositing: 0 TKA");
      console.log("      Expected: REVERT with 'deposit: amount must be greater than 0'");
      await expect(staking.connect(user1).deposit(0))
        .to.be.revertedWith("deposit: amount must be greater than 0");
    });

    it("Should accumulate pending reward on second deposit", async function () {
      await staking.connect(user1).deposit(DEPOSIT_AMOUNT);
      console.log("      1st deposit:", ethers.formatEther(DEPOSIT_AMOUNT), "TKA");

      await time.increase(60);
      console.log("      Time advanced: 60 seconds");

      await staking.connect(user1).deposit(DEPOSIT_AMOUNT);
      console.log("      2nd deposit:", ethers.formatEther(DEPOSIT_AMOUNT), "TKA");

      const stake = await staking.stakes(user1.address);
      console.log("      Total amount:", ethers.formatEther(stake.amount), "TKA");
      console.log("      Pending reward:", ethers.formatEther(stake.pendingReward), "TKA");
      expect(stake.amount).to.equal(DEPOSIT_AMOUNT * 2n);
      expect(stake.pendingReward).to.be.gt(0);
    });

    it("Should mint NFT when totalStakedAmount reaches NFT_PREREQUISITE", async function () {
      console.log("      Depositing:", ethers.formatEther(NFT_PREREQUISITE), "TKA (= NFT_PREREQUISITE)");
      await expect(staking.connect(user1).deposit(NFT_PREREQUISITE))
        .to.emit(staking, "NFTMinted");

      const nftBalance = await nftB.balanceOf(user1.address);
      const mintedCount = await staking.getNFTInfo(user1.address);
      console.log("      User NFT balance:", nftBalance.toString());
      console.log("      Minted NFT count:", mintedCount.toString());
      expect(nftBalance).to.equal(1);
      expect(mintedCount).to.equal(1);
    });

    it("Should set lockEndTime", async function () {
      await staking.connect(user1).deposit(DEPOSIT_AMOUNT);
      const stake = await staking.stakes(user1.address);
      console.log("      Timestamp:   ", stake.timestamp.toString());
      console.log("      Lock end time:", stake.lockEndTime.toString());
      console.log("      Lock duration:", (stake.lockEndTime - stake.timestamp).toString(), "seconds");
      expect(stake.lockEndTime).to.be.gt(stake.timestamp);
    });
  });

  describe("NFT Deposit", function () {
    beforeEach(async function () {
      await staking.connect(user1).deposit(NFT_PREREQUISITE);
      await nftB.connect(user1).setApprovalForAll(await staking.getAddress(), true);
    });

    it("Should deposit NFT successfully", async function () {
      await staking.connect(user1).nftDeposit(0);
      const stake = await staking.stakes(user1.address);
      const nftOwner = await nftB.ownerOf(0);
      console.log("      NFT #0 owner:", nftOwner, "(staking contract)");
      console.log("      Staked NFT count:", stake.nftCount.toString());
      expect(stake.nftCount).to.equal(1);
      expect(nftOwner).to.equal(await staking.getAddress());
    });

    it("Should emit NFTDeposited event", async function () {
      console.log("      Depositing NFT #0");
      console.log("      Expected event: NFTDeposited(user1, 0)");
      await expect(staking.connect(user1).nftDeposit(0))
        .to.emit(staking, "NFTDeposited")
        .withArgs(user1.address, 0);
    });

    it("Should revert if user doesn't own NFT", async function () {
      console.log("      User2 trying to deposit NFT #0 (owned by user1)");
      console.log("      Expected: REVERT with \"You don't own this NFT\"");
      await expect(staking.connect(user2).nftDeposit(0))
        .to.be.revertedWith("You don't own this NFT");
    });
  });

  describe("Claim Reward", function () {
    it("Should claim reward after staking", async function () {
      await staking.connect(user1).deposit(DEPOSIT_AMOUNT);
      console.log("      Deposited:", ethers.formatEther(DEPOSIT_AMOUNT), "TKA");

      await time.increase(86400);
      console.log("      Time advanced: 1 day (86400s)");

      const balanceBefore = await tokenA.balanceOf(user1.address);
      await staking.connect(user1).claimReward();
      const balanceAfter = await tokenA.balanceOf(user1.address);
      const reward = balanceAfter - balanceBefore;
      console.log("      Balance before claim:", ethers.formatEther(balanceBefore), "TKA");
      console.log("      Balance after claim: ", ethers.formatEther(balanceAfter), "TKA");
      console.log("      Reward received:     ", ethers.formatEther(reward), "TKA");
      expect(balanceAfter).to.be.gt(balanceBefore);
    });

    it("Should emit RewardClaimed event", async function () {
      await staking.connect(user1).deposit(DEPOSIT_AMOUNT);
      await time.increase(86400);
      console.log("      Expected event: RewardClaimed(user1, reward)");
      await expect(staking.connect(user1).claimReward())
        .to.emit(staking, "RewardClaimed");
    });

    it("Should revert if no stake", async function () {
      console.log("      User2 has no stake");
      console.log("      Expected: REVERT with 'Staked amount must be greater than 0'");
      await expect(staking.connect(user2).claimReward())
        .to.be.revertedWith("Staked amount must be greater than 0");
    });

    it("Should give bonus APR when NFT is staked", async function () {
      await staking.connect(user1).deposit(NFT_PREREQUISITE);
      await nftB.connect(user1).setApprovalForAll(await staking.getAddress(), true);
      await staking.connect(user1).nftDeposit(0);
      console.log("      Staked:", ethers.formatEther(NFT_PREREQUISITE), "TKA + 1 NFT");

      await time.increase(86400);
      console.log("      Time advanced: 1 day");

      const balanceBefore = await tokenA.balanceOf(user1.address);
      await staking.connect(user1).claimReward();
      const rewardWithNFT = (await tokenA.balanceOf(user1.address)) - balanceBefore;
      console.log("      Reward with NFT bonus:", ethers.formatEther(rewardWithNFT), "TKA");
      console.log("      Base APR:", (await staking.APR()).toString(), "| Bonus APR per NFT:", (await staking.APR_Bonus()).toString());
      expect(rewardWithNFT).to.be.gt(0);
    });
  });

  describe("Withdraw", function () {
    it("Should withdraw after lock period", async function () {
      await staking.connect(user1).deposit(DEPOSIT_AMOUNT);
      console.log("      Deposited:", ethers.formatEther(DEPOSIT_AMOUNT), "TKA");

      await time.increase(20);
      console.log("      Time advanced: 20s (lock = 15s)");

      const balanceBefore = await tokenA.balanceOf(user1.address);
      await staking.connect(user1).withDrawn();
      const balanceAfter = await tokenA.balanceOf(user1.address);
      console.log("      Balance before:", ethers.formatEther(balanceBefore), "TKA");
      console.log("      Balance after: ", ethers.formatEther(balanceAfter), "TKA");
      console.log("      Received back: ", ethers.formatEther(balanceAfter - balanceBefore), "TKA (principal + reward)");

      const stake = await staking.stakes(user1.address);
      console.log("      Stake cleared:  amount =", stake.amount.toString());
      expect(balanceAfter).to.be.gt(balanceBefore);
      expect(stake.amount).to.equal(0);
    });

    it("Should revert if still locked", async function () {
      await staking.connect(user1).deposit(DEPOSIT_AMOUNT);
      console.log("      Deposited, trying to withdraw immediately");
      console.log("      Expected: REVERT with 'Locked account cannot be withdrawn'");
      await expect(staking.connect(user1).withDrawn())
        .to.be.revertedWith("Locked account cannot be withdrawn");
    });

    it("Should revert if no stake", async function () {
      console.log("      User2 has no stake");
      console.log("      Expected: REVERT with 'No stake to withdraw'");
      await expect(staking.connect(user2).withDrawn())
        .to.be.revertedWith("No stake to withdraw");
    });

    it("Should return staked NFTs on withdraw", async function () {
      await staking.connect(user1).deposit(NFT_PREREQUISITE);
      await nftB.connect(user1).setApprovalForAll(await staking.getAddress(), true);
      await staking.connect(user1).nftDeposit(0);
      console.log("      Staked 1M TKA + NFT #0");

      await time.increase(20);
      await staking.connect(user1).withDrawn();

      const nftOwner = await nftB.ownerOf(0);
      console.log("      After withdraw, NFT #0 owner:", nftOwner);
      console.log("      User1 address:               ", user1.address);
      expect(nftOwner).to.equal(user1.address);
    });
  });

  describe("Withdraw NFT", function () {
    beforeEach(async function () {
      await staking.connect(user1).deposit(NFT_PREREQUISITE);
      await nftB.connect(user1).setApprovalForAll(await staking.getAddress(), true);
      await staking.connect(user1).nftDeposit(0);
    });

    it("Should withdraw specific NFT", async function () {
      await staking.connect(user1).withDrawnNFT([0]);
      const nftOwner = await nftB.ownerOf(0);
      const stake = await staking.stakes(user1.address);
      console.log("      Withdrew NFT #0");
      console.log("      NFT #0 owner:", nftOwner);
      console.log("      Staked NFT count:", stake.nftCount.toString());
      expect(nftOwner).to.equal(user1.address);
      expect(stake.nftCount).to.equal(0);
    });

    it("Should revert if NFT not found", async function () {
      console.log("      Trying to withdraw NFT #999 (not staked)");
      console.log("      Expected: REVERT with 'NFT not found'");
      await expect(staking.connect(user1).withDrawnNFT([999]))
        .to.be.revertedWith("NFT not found");
    });
  });

  describe("View Functions", function () {
    it("getStakeDetail should return correct info", async function () {
      await staking.connect(user1).deposit(DEPOSIT_AMOUNT);
      await time.increase(60);

      const detail = await staking.getStakeDetail(user1.address);
      console.log("      Amount:          ", ethers.formatEther(detail.amount), "TKA");
      console.log("      Pending reward:  ", ethers.formatEther(detail.pendingReward), "TKA");
      console.log("      Calculated reward:", ethers.formatEther(detail.calculatedReward), "TKA");
      console.log("      Lock end time:   ", detail.lockEndTime.toString());
      console.log("      NFT count:       ", detail.nftCount.toString());
      expect(detail.amount).to.equal(DEPOSIT_AMOUNT);
      expect(detail.calculatedReward).to.be.gt(0);
    });

    it("getCurrentAPR should return base APR without NFT", async function () {
      await staking.connect(user1).deposit(DEPOSIT_AMOUNT);
      const apr = await staking.getCurrentAPR(user1.address);
      console.log("      Current APR:", apr.toString(), "(base = 800, no NFT bonus)");
      expect(apr).to.equal(800);
    });

    it("getContractBalance should return token balance", async function () {
      const before = await staking.getContractBalance();
      console.log("      Before deposit:", ethers.formatEther(before), "TKA");

      await staking.connect(user1).deposit(DEPOSIT_AMOUNT);
      const after = await staking.getContractBalance();
      console.log("      After deposit: ", ethers.formatEther(after), "TKA");
      expect(before).to.equal(0);
      expect(after).to.equal(DEPOSIT_AMOUNT);
    });
  });

  describe("Owner Functions", function () {
    it("Should update APR", async function () {
      await staking.updateAPR(1000);
      const newAPR = await staking.APR();
      console.log("      Old APR: 800 -> New APR:", newAPR.toString());
      expect(newAPR).to.equal(1000);
    });

    it("Should revert updateAPR if not owner", async function () {
      console.log("      User1 (not owner) trying to update APR");
      console.log("      Expected: REVERT with OwnableUnauthorizedAccount");
      await expect(staking.connect(user1).updateAPR(1000))
        .to.be.revertedWithCustomError(staking, "OwnableUnauthorizedAccount");
    });
  });
});
