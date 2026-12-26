function getConfig() {
  const baseUrl = process.env.TURRANTPE_BASE_URL || 'http://localhost:4000';
  const apiKey = process.env.TURRANTPE_API_KEY;

  if (!apiKey) {
    throw new Error('TURRANTPE_API_KEY is not configured');
  }

  return { baseUrl, apiKey };
}

async function turrantpeFetch(path, options = {}) {
  const { baseUrl, apiKey } = getConfig();

  const res = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `TurrantPe request failed (${res.status})`);
    err.statusCode = res.status >= 500 ? 502 : res.status;
    throw err;
  }

  return data;
}

export async function createTurrantPePayment({
  orderId,
  amountPaise,
  expiresInSeconds,
  redirectUrl,
  note,
}) {
  return turrantpeFetch('/api/merchant/payment-requests', {
    method: 'POST',
    body: JSON.stringify({
      orderId,
      amountPaise,
      expiresInSeconds,
      redirectUrl,
      note,
    }),
  });
}

export async function getTurrantPePaymentStatus(orderId) {
  return turrantpeFetch(`/api/merchant/payment-requests/${encodeURIComponent(orderId)}`);
}

export async function refundTurrantPePayment(orderId) {
  return turrantpeFetch(
    `/api/merchant/payment-requests/${encodeURIComponent(orderId)}/refund`,
    { method: 'POST' }
  );
}
