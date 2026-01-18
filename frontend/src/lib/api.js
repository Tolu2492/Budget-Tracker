let csrfToken = null;

//helper to get and cache CSRF token
async function ensureCsrf() {
  if (csrfToken) return csrfToken;

  const res = await fetch('/api/csrf', {credentials: 'include'});
  const data = await res.json();

  csrfToken = data.csrfToken;
  return csrfToken;
}

//helper to reset CSRF cache (important after logout or 403 CSRF failures)
export function resetCsrf() {
  csrfToken = null;
}

async function request(path, {method = 'GET', body, headers} = {}) {
  const opts = {method, credentials: 'include', headers: {...(headers || {})}};

  //set content type and CSRF for non-GET reqs
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';

    const upper = method.toUpperCase();
    const isSafe = (upper === 'GET' || upper === 'HEAD' || upper === 'OPTIONS');

    if (!isSafe) {
      const token = await ensureCsrf();
      opts.headers['X-CSRF-Token'] = token;
    }

    opts.body = JSON.stringify(body);
  }

  //make the request
  const res = await fetch(path, opts);
  const text = await res.text();

  //try parse JSON response
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch (err) {
      data = {raw: text};
    }
  } else {
    data = null;
  }

  //handle non-200 responses
  if (!res.ok) {
    //if CSRF token is invalid, clear cached token so next request refetches /api/csrf
    if (res.status === 403 && data && data.error === 'Invalid CSRF token') {
      resetCsrf();
    }

    let msg = `Request failed (${res.status})`;

    if (data && data.error) {
      msg = data.error;
    }

    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export const api = {
  //Auth routes
  getMe: () => request('/api/me'),
  register: (email, password) => request('/api/auth/register', {method: 'POST', body: {email, password}}),
  login: (email, password) => request('/api/auth/login', {method: 'POST', body: {email, password}}),
  logout: () => request('/api/auth/logout', {method: 'POST', body: {}}),

  //Budget routes
  listBudgets: (month) => {
    if (month) return request('/api/budgets?month=' + encodeURIComponent(month));
    return request('/api/budgets');
  },
  createBudget: (b) => request('/api/budgets', {method: 'POST', body: b}),
  updateBudget: (id, b) => request(`/api/budgets/${id}`, {method: 'PUT', body: b}),
  deleteBudget: (id) => request(`/api/budgets/${id}`, {method: 'DELETE', body: {}}),

  //Transaction routes
  listTransactions: ({month, limit = 25, offset = 0} = {}) => {
    const qs = new URLSearchParams();
    if (month) qs.set('month', month);
    qs.set('limit', String(limit));
    qs.set('offset', String(offset));
    return request('/api/transactions?' + qs.toString());
  },
  createTransaction: (t) => request('/api/transactions', {method: 'POST', body: t}),
  deleteTransaction: (id) => request(`/api/transactions/${id}`, {method: 'DELETE', body: {}}),
  importMock: () => request('/api/transactions/import/mock', {method: 'POST', body: {}}),

  //Analytics routes
  monthlyTotals: () => request('/api/analytics/monthly-totals'),
  categorySpending: (month) => {
    if (month) return request('/api/analytics/category-spending?month=' + encodeURIComponent(month));
    return request('/api/analytics/category-spending');
  },
  budgetUsage: (month) => request('/api/analytics/budget-usage?month=' + encodeURIComponent(month)),

  //Plaid routes
  plaidStatus: () => request('/api/plaid/status'),
  plaidLinkToken: () => request('/api/plaid/link-token', {method: 'POST', body: {}}),
  plaidExchange: (public_token, institution_name) =>
    request('/api/plaid/exchange', {method: 'POST', body: {public_token, institution_name}}),
  plaidSync: () => request('/api/plaid/sync', {method: 'POST', body: {}}),
};
