import assert from 'node:assert/strict';

const [, , base = 'http://127.0.0.1:8080', platform] = process.argv;
const chainIDs = { aws: 31337, gcp: 31338, azure: 31339 };
if (platform && !Object.hasOwn(chainIDs, platform)) throw new Error('Expected platform must be aws, gcp or azure.');

async function request(path, data) {
  const headers = {};
  const password = process.env.LAB5_HTTP_PASSWORD;
  if (password) headers.Authorization = 'Basic ' + Buffer.from('lab:' + password).toString('base64');

  const options = { headers };
  if (data) {
    options.method = 'POST';
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(data);
  }
  const response = await fetch(new URL(path, base), options);
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  return result;
}

const health = await request('/health');
if (platform) {
  assert.equal(health.platform, platform);
  assert.equal(health.chainId, chainIDs[platform]);
}
assert.equal(health.round, 1, 'Use a fresh deployment.');
assert.equal(health.bets, 0, 'Use a fresh deployment.');
assert.equal(health.maxBets, 100);

let last;
for (let account = 1; account <= 100; account++) {
  const number = (account - 1) % 10 + 1;
  last = await request('/api/bet', { account, number, stake: '0.1' });
}
assert.equal(last.state.round, 2);
assert.match(last.settlementTx, /^0x[0-9a-f]{64}$/i);
const round = last.state.lastRound;
assert.equal(round.pool, '10.0');
assert.equal(round.winners, 10);
assert.equal(round.prize, '1.0');

const claimed = await request('/api/claim', { account: round.number, round: 1 });
assert.match(claimed.tx, /^0x[0-9a-f]{64}$/i);
console.log(JSON.stringify({
  platform: health.platform,
  chainId: health.chainId,
  contract: health.contract,
  deploymentTx: health.deploymentTx,
  settlementTx: last.settlementTx,
  claimTx: claimed.tx,
  round,
}, null, 2));
