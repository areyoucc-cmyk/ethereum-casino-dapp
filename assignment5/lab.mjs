import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import ganache from 'ganache';
import solc from 'solc';
import { BrowserProvider, ContractFactory, formatEther, parseEther } from 'ethers';

export const profiles = { local: 31336, aws: 31337, gcp: 31338, azure: 31339 };

function compile() {
  const source = readFileSync(new URL('./Casino.sol', import.meta.url), 'utf8');
  const settings = {
    evmVersion: 'shanghai',
    optimizer: { enabled: true, runs: 200 },
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object'] } },
  };
  const input = { language: 'Solidity', sources: { 'Casino.sol': { content: source } }, settings };
  const result = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = result.errors?.filter((entry) => entry.severity === 'error') ?? [];
  if (errors.length) throw new Error(errors.map((entry) => entry.formattedMessage).join('\n'));
  return result.contracts['Casino.sol'].Casino;
}

export async function createLab(platform, drawNumber = () => randomInt(1, 11)) {
  const chainId = profiles[platform];
  if (!Number.isInteger(chainId)) throw new Error('PLATFORM must be local, aws, gcp or azure');
  const artifact = compile();
  const chain = ganache.provider({
    chain: { chainId, hardfork: 'shanghai' },
    wallet: { totalAccounts: 101 },
    logging: { quiet: true },
  });
  const provider = new BrowserProvider(chain, undefined, { cacheTimeout: -1 });
  const oracle = await provider.getSigner(0);
  const factory = new ContractFactory(artifact.abi, artifact.evm.bytecode.object, oracle);
  const contract = await factory.deploy();
  const deployment = await contract.deploymentTransaction().wait();
  const accounts = (await provider.send('eth_accounts', [])).slice(1);
  const minBet = await contract.minimumBet();
  const maxBets = await contract.maxAmountOfBets();

  async function state() {
    const id = await contract.currentRound();
    const active = await contract.rounds(id);
    const previous = id > 1n ? await contract.rounds(id - 1n) : null;
    return {
      platform, chainId, contract: await contract.getAddress(),
      deploymentTx: deployment.hash, accountCount: accounts.length,
      round: Number(id), bets: Number(active.bets), maxBets: Number(maxBets),
      pool: formatEther(active.pool), minBet: formatEther(minBet),
      lastRound: previous && {
        round: Number(id - 1n), number: Number(previous.winningNumber),
        winners: Number(previous.winners), prize: formatEther(previous.prize),
        pool: formatEther(previous.pool),
      },
    };
  }

  async function settleIfReady() {
    const round = await contract.rounds(await contract.currentRound());
    if (round.bets !== maxBets) return null;
    const receipt = await (await contract.settle(drawNumber())).wait();
    return receipt.hash;
  }

  async function signerFor(account) {
    if (!Number.isInteger(account) || account < 1 || account > accounts.length) {
      throw new RangeError('Choose a demo account from 1 to 100.');
    }
    return provider.getSigner(accounts[account - 1]);
  }

  async function placeBet({ account, number, stake }) {
    const signer = await signerFor(account);
    if (!Number.isInteger(number) || number < 1 || number > 10) {
      throw new RangeError('Choose a number from 1 to 10.');
    }
    if (typeof stake !== 'string' || !/^\d{1,4}(\.\d{1,18})?$/.test(stake)) {
      throw new RangeError('Enter a valid amount of test ETH.');
    }
    const value = parseEther(stake);
    const bet = await (await contract.connect(signer).bet(number, { value })).wait();
    return bet.hash;
  }

  async function claim({ account, round }) {
    const signer = await signerFor(account);
    if (!Number.isSafeInteger(round) || round < 1) throw new RangeError('Enter a valid round number.');
    const receipt = await (await contract.connect(signer).claim(round)).wait();
    return receipt.hash;
  }

  return { state, settleIfReady, placeBet, claim, close: () => chain.disconnect() };
}
