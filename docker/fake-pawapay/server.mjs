// Fake PawaPay for the isolated E2E stack (test-only, no dependencies).
//
// Implements the slice of the PawaPay v2 API the backend uses, plus a hosted
// "payment page" where a test (or a human) decides the outcome:
//
//   POST /v2/paymentpage          backend → creates a session, returns { redirectUrl }
//   GET  /v2/deposits/:depositId  backend → deposit status (FOUND / NOT_FOUND)
//   GET  /pay/:depositId          browser → simulated payment page ("Payer" / "Simuler un échec")
//   POST /pay/:depositId          browser → records the outcome, sends the callback, redirects to returnUrl
//   POST /e2e/deposits/:depositId API     → same as the page, for API-only provisioning ({ "status": "COMPLETED" | "FAILED" })
//
// Like the real provider, the outcome reaches the backend through the deposit callback,
// and the backend re-reads the deposit status before trusting it.

import http from 'node:http';

const port = Number(process.env.PORT || 8080);
const publicUrl = (process.env.PUBLIC_URL || `http://localhost:${port}`).replace(/\/$/, '');
const callbackUrl = process.env.CALLBACK_URL || '';

/** @type {Map<string, { depositId: string, amount: string, currency: string, reason: string, returnUrl: string, status: string, providerTransactionId?: string, failureReason?: { failureCode: string, failureMessage: string } }>} */
const deposits = new Map();

const OUTCOMES = new Set(['COMPLETED', 'FAILED']);

function send(res, status, body, headers = {}) {
  const payload = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': typeof body === 'string' ? 'text/html; charset=utf-8' : 'application/json',
    ...headers,
  });
  res.end(payload);
}

async function readBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  if ((req.headers['content-type'] || '').includes('application/x-www-form-urlencoded')) {
    return Object.fromEntries(new URLSearchParams(text));
  }
  return JSON.parse(text);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** PawaPay appends the depositId to the merchant return URL unless it is already there. */
function returnUrlFor(deposit) {
  const url = new URL(deposit.returnUrl);
  if (!url.searchParams.has('depositId')) url.searchParams.set('depositId', deposit.depositId);
  return url.toString();
}

async function finalize(deposit, status) {
  deposit.status = status;
  if (status === 'COMPLETED') {
    deposit.providerTransactionId = `FAKE-${deposit.depositId.slice(0, 8).toUpperCase()}`;
    delete deposit.failureReason;
  } else {
    deposit.failureReason = { failureCode: 'PAYMENT_NOT_APPROVED', failureMessage: 'Paiement refusé (simulation E2E).' };
  }
  if (!callbackUrl) return;
  try {
    const response = await fetch(callbackUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ depositId: deposit.depositId, status }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) console.error(`callback for ${deposit.depositId} answered HTTP ${response.status}`);
  } catch (error) {
    // The backend's reconciliation job still picks the status up from GET /v2/deposits.
    console.error(`callback for ${deposit.depositId} failed: ${error.message}`);
  }
}

function paymentPage(deposit) {
  const done = deposit.status !== 'ACCEPTED';
  return `<!doctype html>
<html lang="fr">
<head><meta charset="utf-8"><title>PawaPay — simulation E2E</title>
<style>body{font-family:system-ui,sans-serif;max-width:28rem;margin:4rem auto;text-align:center}button{font-size:1rem;padding:.75rem 1.5rem;margin:.5rem;cursor:pointer}</style>
</head>
<body>
  <h1>PawaPay — simulation E2E</h1>
  <p>${escapeHtml(deposit.reason)}</p>
  <p><strong data-testid="fake-pawapay-amount">${escapeHtml(deposit.amount)} ${escapeHtml(deposit.currency)}</strong></p>
  ${done
    ? `<p>Paiement déjà traité : ${escapeHtml(deposit.status)}</p><p><a href="${escapeHtml(returnUrlFor(deposit))}">Retour au marchand</a></p>`
    : `<form method="post" action="/pay/${encodeURIComponent(deposit.depositId)}">
    <button type="submit" name="status" value="COMPLETED">Payer</button>
    <button type="submit" name="status" value="FAILED">Simuler un échec</button>
  </form>`}
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, publicUrl);
    const [, first, second, third] = url.pathname.split('/');

    if (req.method === 'GET' && url.pathname === '/health') return send(res, 200, { status: 'ok', deposits: deposits.size });

    if (req.method === 'POST' && url.pathname === '/v2/paymentpage') {
      if (!req.headers.authorization) return send(res, 401, { failureReason: { failureCode: 'AUTHENTICATION_ERROR', failureMessage: 'Missing token' } });
      const body = await readBody(req);
      if (!body.depositId || !body.returnUrl || !body.amountDetails?.amount) {
        return send(res, 400, { failureReason: { failureCode: 'INVALID_INPUT', failureMessage: 'depositId, returnUrl and amountDetails are required' } });
      }
      deposits.set(body.depositId, {
        depositId: body.depositId,
        amount: String(body.amountDetails.amount),
        currency: String(body.amountDetails.currency || 'XOF'),
        reason: String(body.reason || 'Paiement'),
        returnUrl: body.returnUrl,
        status: 'ACCEPTED',
      });
      return send(res, 200, { redirectUrl: `${publicUrl}/pay/${encodeURIComponent(body.depositId)}` });
    }

    if (req.method === 'GET' && first === 'v2' && second === 'deposits' && third) {
      const deposit = deposits.get(decodeURIComponent(third));
      if (!deposit) return send(res, 200, { status: 'NOT_FOUND' });
      return send(res, 200, {
        status: 'FOUND',
        data: {
          depositId: deposit.depositId,
          status: deposit.status,
          amount: deposit.amount,
          currency: deposit.currency,
          providerTransactionId: deposit.providerTransactionId ?? null,
          failureReason: deposit.failureReason ?? null,
        },
      });
    }

    if (first === 'pay' && second) {
      const deposit = deposits.get(decodeURIComponent(second));
      if (!deposit) return send(res, 404, '<h1>Session de paiement inconnue</h1>');
      if (req.method === 'GET') return send(res, 200, paymentPage(deposit));
      if (req.method === 'POST') {
        const { status } = await readBody(req);
        if (!OUTCOMES.has(status)) return send(res, 400, '<h1>Résultat de paiement invalide</h1>');
        if (deposit.status === 'ACCEPTED') await finalize(deposit, status);
        return send(res, 303, '', { Location: returnUrlFor(deposit) });
      }
    }

    if (req.method === 'POST' && first === 'e2e' && second === 'deposits' && third) {
      const deposit = deposits.get(decodeURIComponent(third));
      if (!deposit) return send(res, 404, { error: 'unknown deposit' });
      const { status } = await readBody(req);
      if (!OUTCOMES.has(status)) return send(res, 400, { error: 'status must be COMPLETED or FAILED' });
      if (deposit.status === 'ACCEPTED') await finalize(deposit, status);
      return send(res, 200, { depositId: deposit.depositId, status: deposit.status, returnUrl: returnUrlFor(deposit) });
    }

    return send(res, 404, { error: 'not found' });
  } catch (error) {
    console.error(error);
    return send(res, 500, { error: error.message });
  }
});

server.listen(port, () => console.log(`fake PawaPay listening on :${port} (public ${publicUrl}, callback ${callbackUrl || 'disabled'})`));
