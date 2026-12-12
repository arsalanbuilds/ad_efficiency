export class ApiError extends Error {
  constructor(message, status = 0) { super(message); this.status = status; }
}

export async function request(url, body, fetcher = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetcher(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: controller.signal,
    });
    const data = await response.json();
    if (!response.ok) throw new ApiError(data.error || 'The simulation could not complete this request.', response.status);
    return data;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError('The connection was interrupted. Retry to recover the same decision, or restart the simulation.');
  } finally { clearTimeout(timer); }
}

function randomId() {
  // Secure random bytes are available on a local HTTP origin as well as HTTPS.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export class JourneySession {
  constructor(send = request, createId = randomId) {
    this.send = send; this.createId = createId; this.sessionId = null;
    this.observation = null; this.result = null; this.pending = null; this.inflight = null;
    this.task = 'easy';
  }
  async start(task = this.task) {
    const id = this.createId();
    const data = await this.send('/reset', { task, session_id: id });
    this.sessionId = id; this.task = task; this.observation = data.observation;
    this.result = null; this.pending = null; this.inflight = null;
    return data;
  }
  commit(ad, bid) {
    if (this.result) return Promise.resolve(this.result);
    if (this.inflight) return this.inflight;
    if (!this.observation) return Promise.reject(new Error('Start a session first.'));
    if (!this.pending) this.pending = {
      session_id: this.sessionId, request_id: this.createId(),
      expected_step_number: this.observation.step_number,
      selected_ad: ad, bid_amount: bid,
    };
    this.inflight = this.send('/step', this.pending).then(data => {
      this.result = data;
      this.observation = data.observation;
      this.pending = null;
      return data;
    }).finally(() => { this.inflight = null; });
    return this.inflight;
  }
  nextDecision() {
    if (!this.result || this.result.done) throw new Error('There is no next decision in this episode.');
    this.result = null; this.pending = null;
  }
}
