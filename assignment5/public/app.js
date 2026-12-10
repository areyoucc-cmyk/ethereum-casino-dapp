const byId = (id) => document.getElementById(id);
const betForm = byId('bet-form');
const claimForm = byId('claim-form');
const buttons = document.querySelectorAll('button');
const labels = { local: 'Local lab', aws: 'AWS profile', gcp: 'Google Cloud profile', azure: 'Azure profile' };
let ready = false;
let busy = false;

function updateButtons() {
  for (const button of buttons) button.disabled = !ready || busy;
}

async function request(path, data) {
  const options = data && {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  };
  const response = await fetch(path, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error);
  return result;
}

function show(state) {
  byId('network').textContent = labels[state.platform] + ' · Chain ' + state.chainId;
  byId('round').textContent = state.round;
  byId('bets').textContent = state.bets + ' / ' + state.maxBets;
  byId('pool').textContent = state.pool + ' test ETH';
  byId('minimum').textContent = state.minBet + ' test ETH';
  byId('contract').textContent = 'Contract ' + state.contract;
  if (state.lastRound) {
    const last = state.lastRound;
    byId('last-round').textContent = 'Round ' + last.round + ' drew ' + last.number
      + '. Winners: ' + last.winners + '. Prize per winner: ' + last.prize + ' test ETH.';
    if (!claimForm.elements.round.value) claimForm.elements.round.value = last.round;
  }
  if (!ready) {
    for (const form of [betForm, claimForm]) {
      for (let i = 1; i <= state.accountCount; i++) form.elements.account.add(new Option('Account ' + i, i));
    }
    ready = true;
  }
  updateButtons();
}

function handle(form, path, makeInput, verb) {
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    busy = true;
    updateButtons();
    try {
      const result = await request(path, makeInput(form.elements));
      show(result.state);
      byId('message').textContent = verb + ' confirmed. Transaction ' + result.tx
        + (result.settlementTx ? '. Draw transaction ' + result.settlementTx : '');
    } catch (error) {
      byId('message').textContent = error.message;
    } finally {
      busy = false;
      updateButtons();
    }
  });
}

handle(betForm, '/api/bet', (input) => ({
  account: Number(input.account.value), number: Number(input.number.value), stake: input.stake.value,
}), 'Bet');
handle(claimForm, '/api/claim', (input) => ({
  account: Number(input.account.value), round: Number(input.round.value),
}), 'Claim');

async function refresh() {
  if (busy) return;
  try {
    show(await request('/api/state'));
  } catch (error) {
    byId('message').textContent = error.message;
  }
}
refresh();
setInterval(refresh, 8000);
