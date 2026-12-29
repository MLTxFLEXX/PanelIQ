const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, status, details = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

/**
 * Lightweight fetch wrapper sending httpOnly cookies (`credentials: 'include'`)
 * and normalizing JSON error payloads from Express.
 */
async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const headers = {
    ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    credentials: 'include',
    headers,
  });

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    throw new ApiError(
      data?.error || `Request failed with status ${response.status}.`,
      response.status,
      data?.details || null
    );
  }

  return data;
}

export const api = {
  // Auth
  register: (payload) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/api/auth/me'),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  // Resume
  uploadResume: (file) => {
    const formData = new FormData();
    formData.append('resume', file);
    return request('/api/user/resume', { method: 'POST', body: formData });
  },
  deleteResume: () => request('/api/user/resume', { method: 'DELETE' }),

  // Tracks
  getTracks: (domain) => {
    const query = domain && domain !== 'ALL' ? `?domain=${encodeURIComponent(domain)}` : '';
    return request(`/api/tracks${query}`);
  },

  // Sessions
  createSession: (trackId) =>
    request('/api/sessions', { method: 'POST', body: JSON.stringify({ trackId }) }),
  getSessions: () => request('/api/sessions'),
  getSession: (sessionId) => request(`/api/sessions/${encodeURIComponent(sessionId)}`),

  // Live 3-panelist interview orchestration
  sendInterviewTurn: (sessionId, payload) =>
    request(`/api/interview/${encodeURIComponent(sessionId)}/turn`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Phase 3 multimodal whiteboard & code review (Gemini Vision)
  submitWhiteboard: (sessionId, payload) =>
    request(`/api/interview/${encodeURIComponent(sessionId)}/whiteboard`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Phase 4 final scored evaluation report
  completeInterview: (sessionId, force = false) =>
    request(`/api/interview/${encodeURIComponent(sessionId)}/complete`, {
      method: 'POST',
      body: JSON.stringify({ force }),
    }),

  // Phase 4 Razorpay UPI / card payments
  getPaymentPackages: () => request('/api/payments/packages'),
  createPaymentOrder: (packageId) =>
    request('/api/payments/create-order', {
      method: 'POST',
      body: JSON.stringify({ packageId }),
    }),
  verifyPayment: (payload) =>
    request('/api/payments/verify-payment', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
