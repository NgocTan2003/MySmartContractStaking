const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("NFTB", function () {
  let nftB, owner, user1;

  beforeEach(async function () {
    [owner, user1] = await ethers.getSigners();
    const NFTB = await ethers.getContractFactory("NFTB");
    nftB = await NFTB.deploy();
    await nftB.waitForDeployment();
  });

  describe("Deployment", function () {
    it("Should set correct name and symbol", async function () {
      const name = await nftB.name();
      const symbol = await nftB.symbol();
      console.log("      Name:", name, "| Symbol:", symbol);
      expect(name).to.equal("NFT B");
      expect(symbol).to.equal("NFTB");
    });
  });

  describe("safeMint", function () {
    it("Should mint NFT with incrementing tokenId", async function () {
      await nftB.safeMint(user1.address);
      const owner0 = await nftB.ownerOf(0);
      console.log("      Token #0 owner:", owner0);

      await nftB.safeMint(user1.address);
      const owner1 = await nftB.ownerOf(1);
      console.log("      Token #1 owner:", owner1);
      console.log("      User address:  ", user1.address);

      expect(owner0).to.equal(user1.address);
      expect(owner1).to.equal(user1.address);
    });

    it("Should increment balance", async function () {
      await nftB.safeMint(user1.address);
      await nftB.safeMint(user1.address);
      const balance = await nftB.balanceOf(user1.address);
      console.log("      Minted: 2 NFTs");
      console.log("      User NFT balance:", balance.toString());
      expect(balance).to.equal(2);
    });
  });
});
