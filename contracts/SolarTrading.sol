// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract SolarTrading {
    address public oracle; // smart meter authority (admin)
    struct Offer { address seller; uint256 units; uint256 price; bool active; }

    mapping(address => bool) public registered;
    mapping(address => uint256) public energy;   // available kWh
    mapping(address => uint256) public earnings; // wei
    Offer[] public offers;

    event Registered(address user);
    event Generated(address user, uint256 units);
    event Listed(uint256 id, address seller, uint256 units, uint256 price);
    event Bought(uint256 id, address buyer, uint256 units, uint256 paid);
    event Cancelled(uint256 id);

    constructor() { oracle = msg.sender; }

    modifier onlyOracle() { require(msg.sender == oracle, "Only oracle"); _; }

    function register(address user) external onlyOracle {
        registered[user] = true;
        emit Registered(user);
    }

    // Smart meter reports surplus solar energy
    function recordSurplus(address user, uint256 units) external onlyOracle {
        require(registered[user], "Not registered");
        energy[user] += units;
        emit Generated(user, units);
    }

    // price = wei per kWh. Listed units are locked (no double selling)
    function createOffer(uint256 units, uint256 price) external {
        require(units > 0 && price > 0, "Invalid values");
        require(energy[msg.sender] >= units, "Not enough energy");
        energy[msg.sender] -= units;
        offers.push(Offer(msg.sender, units, price, true));
        emit Listed(offers.length - 1, msg.sender, units, price);
    }

    function buy(uint256 id, uint256 units) external payable {
        require(registered[msg.sender], "Not registered");
        Offer storage o = offers[id];
        require(o.active && units > 0 && units <= o.units, "Not available");
        require(msg.sender != o.seller, "Own offer");
        require(msg.value == units * o.price, "Wrong payment");
        o.units -= units;
        if (o.units == 0) o.active = false;
        energy[msg.sender] += units;
        earnings[o.seller] += msg.value;
        emit Bought(id, msg.sender, units, msg.value);
    }

    function cancel(uint256 id) external {
        Offer storage o = offers[id];
        require(o.active && o.seller == msg.sender, "Not allowed");
        o.active = false;
        energy[msg.sender] += o.units;
        o.units = 0;
        emit Cancelled(id);
    }

    // Pull payment: safe against reentrancy
    function withdraw() external {
        uint256 amount = earnings[msg.sender];
        require(amount > 0, "Nothing to withdraw");
        earnings[msg.sender] = 0;
        (bool ok, ) = payable(msg.sender).call{value: amount}("");
        require(ok, "Transfer failed");
    }

    function offerCount() external view returns (uint256) { return offers.length; }
}
