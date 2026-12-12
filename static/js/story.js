import { JourneySession } from './session.mjs';

const $ = id => document.getElementById(id);
const icons = { tech_ad: 'laptop', shopping_ad: 'bag', general_ad: 'sun' };
const ads = { tech_ad: ['Tech ad', 'Laptops & gadgets'], shopping_ad: ['Shopping ad', 'Style & everyday finds'], general_ad: ['General ad', 'Food & lifestyle'] };
const descriptions = [
  ['Meet your visitor.', 'The simulation generates technology and shopping interest scores for this fictional visitor.', 'The same profile stays with you for the whole episode.', 'Every decision starts with the visitor’s interests.'],
  ['Choose an ad.', 'Try the rule’s match or choose another ad.', 'A fixed interest rule sets the initial choice. Trained models are separate, in Experiments.', 'The ad you choose is the one that gets shown.'],
  ['Set your bid.', 'The bid is what you spend to show the ad once, even when there’s no click.', 'The click chance stays the same at any bid. There are no competing bidders.', 'Each bid comes out of the episode budget.'],
  ['See the response.', 'The selected ad and the visitor’s interests set the click chance, with a small random adjustment.', 'The simulation draws a click or no click at random using that chance.', 'The ad was shown once to the fictional visitor.'],
  ['Review the result.', 'See what you spent and how this decision changed the episode.', 'The reward is a learning score based on the click outcome, interest match, bid penalty and change in episode click rate.', 'The result updates after each ad.'],
];
const session = new JourneySession();
let world = null;
function syncWorld() { world?.setState({ stage, selectedAd, bid, result: session.result, observation: session.observation }); }
function worldFallback(message) {
  $('world').classList.remove('has-3d');
  $('world-controls').hidden = true;
  $('world-status').textContent = message;
}
// Keep the functional simulation available even if WebGL or the engine cannot load.
import('./world.js').then(({ createWorld }) => {
  world = createWorld($('world-canvas'), {
    onSelect(ad) {
      if (busy || error || stage !== 1 || session.result || session.pending) return;
      selectedAd = ad; render(); announce(`${ads[ad][0]} selected.`);
    },
    onFailure: worldFallback,
  });
  syncWorld();
}).catch(err => {
  worldFallback('Illustration view · 3D unavailable on this device');
  console.warn('3D view could not start:', err.message);
});
let stage = 0, busy = false, playing = false, timer = null, selectedAd = 'tech_ad', bid = 10, error = false, retryAction = null;
const fmt = (value, digits = 2) => Number(value).toLocaleString('en-US', { maximumFractionDigits: digits });
const clickChance = value => `${fmt(value * 100, 1)}%`;
const units = value => `${fmt(value)} simulation ${value === 1 ? 'unit' : 'units'}`;
const pct = value => `${Math.round(Number(value) * 100)}%`;
const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const selectedTaskName = () => ({ easy: 'Tech enthusiast', medium: 'Mixed interests', hard: 'Curious visitor' }[session.task]);

function announce(message) { $('announcement').textContent = message; }
// Keep the initial selection and its explanation aligned with environment._get_best_ad.
function interestMatch(observation) {
  if (observation.user_tech_interest > 0.6) return ['tech_ad', 'technology interest is above 60%'];
  if (observation.user_shopping_interest > 0.6) return ['shopping_ad', 'shopping interest is above 60% and technology interest is 60% or lower'];
  return ['general_ad', 'both interest scores are 60% or lower'];
}

function responseOutcome(result) {
  return result.info.clicked ? 'A click happened.' : 'No click this time.';
}

function announceStage() {
  const r = session.result;
  const title = descriptions[stage][0];
  if (stage === 3) announce(`${title} ${responseOutcome(r)} Simulated click chance: ${clickChance(r.info.click_prob)}.`);
  else if (stage === 4) announce(`${title} Spent ${units(bid)}. ${units(r.info.budget_left)} remain.`);
  else announce(`${title} ${descriptions[stage][1]}`);
}

function bidHint(value) {
  return value > 20
    ? 'This bid deducts 0.5 points before the reward score is capped.'
    : 'Bids above 20 units reduce the reward score by 0.5 points before the cap.';
}

function stop() { playing = false; clearTimeout(timer); timer = null; updateControls(); }
function updateControls() {
  $('next').disabled = busy || !session.observation || error;
  $('next').textContent = busy ? 'One moment…' : stage === 4 ? (session.result?.done ? 'New episode' : 'Next decision') : stage === 2 ? 'Show this ad' : 'Next step';
  $('back').disabled = busy || stage === 0 || error;
  $('play').disabled = busy || !session.observation || error || stage === 4;
  $('play').setAttribute('aria-pressed', String(playing));
  $('play').setAttribute('aria-label', playing ? 'Pause walkthrough' : 'Play walkthrough');
  $('play').innerHTML = icon(playing ? 'pause' : 'play');
  $('restart').disabled = busy;
  document.querySelectorAll('[data-task]').forEach(b => { b.disabled = busy; b.setAttribute('aria-pressed', String(b.dataset.task === session.task)); });
  document.querySelectorAll('[data-step]').forEach(b => {
    const i = Number(b.dataset.step);
    b.disabled = busy || error || !session.observation || (i > 2 && !session.result);
    b.parentElement.classList.toggle('complete', i < stage);
    if (i === stage) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  document.querySelectorAll('[data-scene-step]').forEach(b => {
    const i = Number(b.dataset.sceneStep);
    b.disabled = busy || error || !session.observation || (i === 4 && !session.result);
    b.classList.toggle('is-active', i === 0 ? stage === 0 : i === 1 ? (stage === 1 || stage === 2) : stage >= 3);
  });
  document.querySelectorAll('input[name="ad"], #bid').forEach(input => { input.disabled = busy || !!session.result || !!session.pending; });
}

function showError(err, action) {
  error = true; retryAction = action; stop();
  $('error-box').hidden = false;
  $('error-text').textContent = err.status === 409 ? `${err.message} Restart to begin a fresh episode.` : err.message;
  $('retry').hidden = err.status === 409 || err.status === 400;
  announce(err.message);
  updateControls();
}
function clearError() { error = false; $('error-box').hidden = true; retryAction = null; }

function render() {
  syncWorld();
  const [title, description, note, caption] = descriptions[stage];
  $('stage-title').textContent = title;
  $('stage-description').textContent = description;
  $('stage-note').textContent = note;
  $('review-note').hidden = !session.result || stage >= 3;
  $('scene-caption').textContent = caption;
  $('step-kicker').textContent = `STEP 0${stage + 1} / 05`;
  $('world').dataset.stage = stage;
  $('floating-ad').innerHTML = icon(icons[selectedAd]);
  const o = session.observation;
  if (!o) { updateControls(); return; }
  $('episode-label').textContent = `Decision ${session.result ? o.step_number : o.step_number + 1} of 10 · ${fmt(o.current_budget)} units left`;
  if (stage === 0) {
    $('stage-content').innerHTML = `<div class="profile-card"><span class="avatar">${icon('person')}</span><div><strong>${selectedTaskName()}</strong><small>Fictional visitor</small></div></div><div class="interest"><div class="interest-label"><span>Technology interest</span><span>${pct(o.user_tech_interest)}</span></div><div class="meter" aria-hidden="true"><span style="width:${pct(o.user_tech_interest)}"></span></div></div><div class="interest shopping"><div class="interest-label"><span>Shopping interest</span><span>${pct(o.user_shopping_interest)}</span></div><div class="meter" aria-hidden="true"><span style="width:${pct(o.user_shopping_interest)}"></span></div></div><p class="profile-note">Higher scores mean stronger interests. You’ll see the chance of a click after showing an ad.</p>`;
  } else if (stage === 1) {
    const [match, reason] = interestMatch(o);
    $('stage-content').innerHTML = `<fieldset class="ad-options" aria-describedby="match-note"><legend class="sr-only">Choose an advertisement</legend>${Object.entries(ads).map(([key, [name, detail]]) => `<label class="ad-option"><input type="radio" name="ad" value="${key}" ${selectedAd === key ? 'checked' : ''}>${icon(icons[key])}<span><strong>${name}</strong><small>${detail}</small></span></label>`).join('')}</fieldset>
      <p class="profile-note" id="match-note">The interest rule picks the ${ads[match][0].toLowerCase()} because ${reason}.</p>`;
    document.querySelectorAll('input[name="ad"]').forEach(input => input.addEventListener('change', () => { selectedAd = input.value; $('floating-ad').innerHTML = icon(icons[selectedAd]); syncWorld(); }));
  } else if (stage === 2) {
    const available = session.result ? o.current_budget + bid : o.current_budget;
    $('stage-content').innerHTML = `<label for="bid" class="field-label">Your bid <span>${ads[selectedAd][0]}</span></label><div class="bid-input-wrap"><input id="bid" type="number" inputmode="decimal" min="0" max="${available}" step="0.01" value="${bid}" aria-describedby="bid-warning"><span>simulation<br>units</span></div><div class="budget-row"><span>Available before decision</span><strong>${fmt(available)} units</strong></div><div class="budget-row"><span>${session.result ? 'Remaining after spend' : 'Projected remaining'}</span><strong id="budget-after">${fmt(available - bid)} units</strong></div><p class="bid-warning" id="bid-warning">${bidHint(bid)}</p>`;
    $('bid').addEventListener('input', () => {
      const value = $('bid').valueAsNumber;
      const valid = Number.isFinite(value) && value >= 0 && value <= available && $('bid').checkValidity();
      $('bid').setAttribute('aria-invalid', String(!valid));
      $('next').disabled = !valid;
      $('play').disabled = !valid;
      if (!valid) {
        stop();
        $('next').disabled = true;
        $('play').disabled = true;
        $('budget-after').textContent = '—';
        $('bid-warning').textContent = `Enter a bid from 0 to ${fmt(available)} units, with up to two decimal places.`;
        return;
      }
      bid = value;
      syncWorld();
      $('budget-after').textContent = `${fmt(available - bid)} units`;
      $('bid-warning').textContent = bidHint(value);
    });
  } else if (stage === 3) {
    const r = session.result;
    $('stage-content').innerHTML = `<div class="response-visual"><span class="response-orb">${icon(r.info.clicked ? 'check' : 'person')}</span><strong>${responseOutcome(r)}</strong><p>${ads[selectedAd][0]} was shown.<br>Simulated click chance: <b>${clickChance(r.info.click_prob)}</b>.</p></div>`;
  } else {
    const r = session.result;
    $('stage-content').innerHTML = `<div class="result-grid"><div class="result-cell"><span>Decision reward</span><strong>${r.reward.value > 0 ? '+' : ''}${fmt(r.reward.value, 3)}</strong></div><div class="result-cell"><span>Simulation units left</span><strong>${fmt(r.info.budget_left)}</strong></div><div class="result-cell"><span>Episode click rate</span><strong>${pct(o.current_ctr)}</strong></div><div class="result-cell"><span>Ads shown</span><strong>${o.impressions_shown}</strong></div></div><p class="result-caption">Spent ${fmt(bid)} of ${units(r.info.budget_left + bid)} to show this ad. ${r.info.correct_match ? 'Your ad earned an interest match point.' : `The interest rule would have picked the ${ads[r.info.best_ad][0].toLowerCase()}.`} ${r.done ? 'This episode is complete.' : 'The next decision keeps this visitor.'}</p>`;
  }
  updateControls();
}

async function start(task = session.task) {
  if (busy) return;
  stop(); clearError(); busy = true; updateControls();
  try {
    await session.start(task);
    stage = 0; bid = 10;
    [selectedAd] = interestMatch(session.observation);
    announce('New episode ready. Meet your fictional visitor.');
  } catch (err) { showError(err, () => start(task)); }
  finally { busy = false; render(); }
}

async function next() {
  if (busy || error || !session.observation) return;
  if (stage === 2 && $('bid') && !$('bid').checkValidity()) { $('bid').reportValidity(); stop(); return; }
  if (stage === 4) {
    stop();
    if (session.result.done) return start();
    session.nextDecision(); stage = 1; bid = Math.min(10, session.observation.current_budget); render(); announceStage(); return;
  }
  if (stage === 2) {
    clearError(); busy = true; updateControls();
    try { await session.commit(selectedAd, bid); stage = 3; }
    catch (err) { showError(err, () => next()); }
    finally { busy = false; render(); }
  } else { stage++; render(); }
  if (!error) announceStage();
  if (stage === 4) stop(); else if (playing && !error) schedule();
}
function schedule() { clearTimeout(timer); timer = setTimeout(next, 2600); }
function goTo(value) {
  if (busy || error || !session.observation || (value > 2 && !session.result)) return;
  stop(); stage = value; render(); announceStage();
}
$('next').addEventListener('click', () => { stop(); next(); });
$('back').addEventListener('click', () => goTo(Math.max(0, stage - 1)));
$('restart').addEventListener('click', () => start());
$('retry').addEventListener('click', () => { const action = retryAction; clearError(); if (action) action(); });
$('play').addEventListener('click', () => { if (playing) stop(); else { playing = true; updateControls(); schedule(); announce('Walkthrough playing. Current ad and bid will be used.'); } });
document.querySelectorAll('[data-step]').forEach(b => b.addEventListener('click', () => goTo(Number(b.dataset.step))));
document.querySelectorAll('[data-scene-step]').forEach(b => b.addEventListener('click', () => goTo(Number(b.dataset.sceneStep))));
document.querySelectorAll('[data-task]').forEach(b => b.addEventListener('click', () => start(b.dataset.task)));
document.querySelectorAll('[data-open-help]').forEach(b => b.addEventListener('click', () => { stop(); $('help-dialog').showModal(); }));
$('close-help').addEventListener('click', () => $('help-dialog').close());
$('help-dialog').addEventListener('click', e => { if (e.target === $('help-dialog')) { const r = e.target.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) e.target.close(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
window.addEventListener('pagehide', stop);
start();
