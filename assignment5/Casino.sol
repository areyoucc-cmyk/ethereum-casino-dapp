// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.30;

contract Casino {
    uint256 public constant minimumBet = 0.1 ether;
    uint256 public constant maxAmountOfBets = 100;
    address public immutable oracle;
    uint256 public currentRound = 1;

    struct Round {
        uint256 bets;
        uint256 pool;
        uint256 prize;
        uint256 winners;
        uint8 winningNumber;
    }

    struct Entry {
        uint8 number;
        bool claimed;
    }

    mapping(uint256 => Round) public rounds;
    mapping(uint256 => mapping(address => Entry)) public entries;
    mapping(uint256 => mapping(uint8 => uint256)) private picks;

    event BetPlaced(uint256 indexed round, address indexed player, uint8 number, uint256 stake);
    event RoundSettled(uint256 indexed round, uint8 winningNumber, uint256 winners, uint256 prize);
    event PrizeClaimed(uint256 indexed round, address indexed player, uint256 prize);

    constructor() {
        oracle = msg.sender;
    }

    function bet(uint8 numberSelected) external payable {
        require(numberSelected >= 1 && numberSelected <= 10, "Choose a number from 1 to 10");
        require(msg.value >= minimumBet, "Minimum stake is 0.1 test ETH");

        uint256 id = currentRound;
        Round storage round = rounds[id];
        require(round.bets < maxAmountOfBets, "Round is waiting for its draw");
        require(entries[id][msg.sender].number == 0, "This account already bet in this round");

        entries[id][msg.sender].number = numberSelected;
        picks[id][numberSelected]++;
        round.bets++;
        round.pool += msg.value;
        emit BetPlaced(id, msg.sender, numberSelected, msg.value);
    }

    function settle(uint8 winningNumber) external {
        require(msg.sender == oracle, "Only the lab oracle can settle");
        require(winningNumber >= 1 && winningNumber <= 10, "Invalid winning number");

        uint256 id = currentRound;
        Round storage round = rounds[id];
        require(round.bets == maxAmountOfBets, "Round must have 100 bets");

        uint256 winners = picks[id][winningNumber];
        uint256 prize = winners == 0 ? 0 : round.pool / winners;
        round.winningNumber = winningNumber;
        round.winners = winners;
        round.prize = prize;
        currentRound = id + 1;
        rounds[currentRound].pool = round.pool - winners * prize;

        emit RoundSettled(id, winningNumber, winners, prize);
    }

    function claim(uint256 roundId) external {
        Round storage round = rounds[roundId];
        Entry storage entry = entries[roundId][msg.sender];
        require(round.winningNumber != 0 && entry.number == round.winningNumber, "No prize for this account");
        require(!entry.claimed, "Prize already claimed");

        entry.claimed = true;
        uint256 prize = round.prize;
        (bool paid, ) = payable(msg.sender).call{value: prize}("");
        require(paid, "Payout failed");
        emit PrizeClaimed(roundId, msg.sender, prize);
    }
}
