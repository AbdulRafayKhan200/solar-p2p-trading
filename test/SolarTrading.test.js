const assert = require("assert");
const { ethers } = require("hardhat");

describe("SolarTrading", () => {
  let c, seller, buyer;
  beforeEach(async () => {
    [, seller, buyer] = await ethers.getSigners();
    c = await (await ethers.getContractFactory("SolarTrading")).deploy();
    await c.register(seller.address);
    await c.register(buyer.address);
    await c.recordSurplus(seller.address, 10);
  });
  it("trades energy and pays the seller", async () => {
    await c.connect(seller).createOffer(3, 100);
    await c.connect(buyer).buy(0, 3, { value: 300 });
    assert.equal(await c.energy(buyer.address), 3n);
    assert.equal(await c.earnings(seller.address), 300n);
    await c.connect(seller).withdraw();
    assert.equal(await c.earnings(seller.address), 0n);
  });
  it("only oracle can record energy", async () => {
    await assert.rejects(c.connect(buyer).recordSurplus(buyer.address, 5), /Only oracle/);
  });
  it("rejects overselling and wrong payment", async () => {
    await assert.rejects(c.connect(seller).createOffer(11, 100), /Not enough energy/);
    await c.connect(seller).createOffer(3, 100);
    await assert.rejects(c.connect(buyer).buy(0, 3, { value: 1 }), /Wrong payment/);
  });
});
