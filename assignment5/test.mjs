import assert from 'node:assert/strict';
import { test } from 'node:test';
import { start } from './server.mjs';

for (const [platform, chainId] of [['aws', 31337], ['gcp', 31338], ['azure', 31339]]) {
  test(platform + ': deploy, place 100 bets, settle on-chain and claim', async (t) => {
    const service = await start({ platform, port: 0, drawNumber: () => 7 });
    t.after(() => service.close());
    async function get(path) {
      const response = await fetch(service.url + path);
      assert.equal(response.status, 200);
      return response;
    }
    async function post(path, body, status = 200) {
      const response = await fetch(service.url + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      assert.equal(response.status, status, JSON.stringify(result));
      return result;
    }

    const page = await (await get('/')).text();
    assert.match(page, /Casino Cloud Lab/);
    await get('/app.js');
    await get('/style.css');
    const health = await (await get('/health')).json();
    assert.equal(health.chainId, chainId);
    assert.equal(health.platform, platform);
    assert.equal(health.maxBets, 100);
    assert.equal(health.accountCount, 100);
    assert.match(health.contract, /^0x[0-9a-f]{40}$/i);

    await post('/api/bet', { account: 1, number: 11, stake: '0.1' }, 400);
    await post('/api/bet', { account: 1, number: 7, stake: '0.09' }, 422);
    const first = await post('/api/bet', { account: 1, number: 7, stake: '0.1' });
    assert.equal(first.state.pool, '0.1');
    await post('/api/bet', { account: 1, number: 7, stake: '0.1' }, 422);
    await post('/api/claim', { account: 1, round: 1 }, 422);

    let last;
    for (let account = 2; account <= 100; account++) {
      const number = account <= 40 ? 7 : 1;
      last = await post('/api/bet', { account, number, stake: '0.1' });
      if (account < 100) {
        assert.equal(last.state.bets, account);
        assert.equal(last.state.round, 1);
      }
    }

    assert.match(last.settlementTx, /^0x[0-9a-f]{64}$/i);
    assert.equal(last.state.round, 2);
    assert.equal(last.state.bets, 0);
    assert.equal(last.state.pool, '0.0');
    assert.deepEqual(last.state.lastRound, { round: 1, number: 7, winners: 40, prize: '0.25', pool: '10.0' });

    const claim = await post('/api/claim', { account: 1, round: 1 });
    assert.match(claim.tx, /^0x[0-9a-f]{64}$/i);
    await post('/api/claim', { account: 1, round: 1 }, 422);
    await post('/api/claim', { account: 100, round: 1 }, 422);
    const next = await post('/api/bet', { account: 1, number: 7, stake: '0.1' });
    assert.equal(next.state.bets, 1);
    t.diagnostic(JSON.stringify({
      platform, chainId, contract: health.contract, deployment: health.deploymentTx,
      firstBet: first.tx, settlement: last.settlementTx, prizeClaim: claim.tx, round: last.state.lastRound,
    }));
  });
}
