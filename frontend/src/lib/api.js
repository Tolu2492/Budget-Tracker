let csrfToken = null;

// Retrieve a CSRF token from the backend when one is not already available.
async function ensureCsrf() {
  if (csrfToken) {
    return csrfToken;
  }

  // Request a fresh CSRF token from the backend.
  const res = await fetch('/api/csrf', {credentials: 'include'});
  const data = await res.json();
  
  csrfToken = data.csrfToken;
  return csrfToken;
}

// Clear the stored CSRF token so a new one will be requested.
export function resetCsrf() {
  csrfToken = null;
}

// Send an API request with shared authentication, CSRF, and error handling.
async function request(path, {method = 'GET', body, headers} = {}) {
  const opts = {method, credentials: 'include', headers: {...(headers || {})}};

  // Prepare the request body when one is provided.
  if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';

    const upper = method.toUpperCase();
    const safe = upper === 'GET' || upper === 'HEAD' || upper === 'OPTIONS';

    if (!safe) {
      opts.headers['X-CSRF-Token'] = await ensureCsrf();
    }

    // Convert the request body into JSON.
    opts.body = JSON.stringify(body);
  }

  // Send the request to the backend.
  const res = await fetch(path, opts);
  // Read the response as text before attempting to parse JSON.
  const text = await res.text();
  let data = null;

  // Parse the response body when one is present.
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = {raw: text};
    }
  }

  // Convert unsuccessful responses into JavaScript errors.
  if (!res.ok) {
    // Clear the cached CSRF token if the backend reports that it is invalid.
    if (res.status === 403 && data && data.error === 'Invalid CSRF token') {
      resetCsrf();
    }
    let errorMessage = `Request failed (${res.status})`;

    // Use the backend error message when one is provided.
    if (data && data.error) {
      errorMessage = data.error;
    }

    // Attach the status code and response data to the error.
    const err = new Error(errorMessage);

    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

// Provide frontend helper functions for each backend API endpoint.
export const api = {
  // Return the currently authenticated users information.
  getMe: function () {
    return request('/api/me');
  },

  // Create a new user account.
  register: function (email, password) {
    return request('/api/auth/register', {method: 'POST', body: {email, password}});
  },

  // Authenticate an existing user.
  login: function (email, password) {
    return request('/api/auth/login', {method: 'POST', body: {email, password}});
  },

  // End the current user session.
  logout: function () {
    return request('/api/auth/logout', {method: 'POST', body: {}});
  },

  // Return all categories or only categories that can be used for budgets.
  listCategories: function (budgetableOnly = false) {
    let path = '/api/categories';
    if (budgetableOnly) {
      path += '?budgetable=true';
    }

    return request(path);
  },

  // Return the current user merchant category rules.
  listMerchantOverrides: function () {
    return request('/api/categories/overrides');
  },

  // Create or update a merchant category rule.
  createMerchantOverride: function (merchant, category_id) {
    return request('/api/categories/overrides', {method: 'POST', body: {merchant, category_id}});
  },

  // Delete a merchant category rule.
  deleteMerchantOverride: function (id) {
    return request(`/api/categories/overrides/${id}`, {method: 'DELETE', body: {}});
  },

  // Return budgets with an optional activity month filter.
  listBudgets: function (month) {
    let path = '/api/budgets';
    if (month) {
      path += '?month=' + encodeURIComponent(month);
    }
    return request(path);
  },

  // Create a new budget.
  createBudget: function (budget) {
    return request('/api/budgets', {method: 'POST', body: budget});
  },

  // Update an existing budget.
  updateBudget: function (id, budget) {
    return request(`/api/budgets/${id}`, {method: 'PUT', body: budget});
  },

  // Delete an existing budget.
  deleteBudget: function (id) {
    return request(`/api/budgets/${id}`, {method: 'DELETE', body: {}});
  },

  // Return paginated transactions with optional month and category filters.
  listTransactions: function ({month, categoryId, limit = 10, offset = 0} = {}) {
    const qs = new URLSearchParams();
    if (month) {
      qs.set('month', month);
    }
    if (categoryId) {
      qs.set('categoryId', categoryId);
    }

    qs.set('limit', String(limit));
    qs.set('offset', String(offset));
    return request('/api/transactions?' + qs.toString());
  },

  // Create a new manually entered transaction.
  createTransaction: function (transaction) {
    return request('/api/transactions', {method: 'POST', body: transaction});
  },

  // Change the category assigned to a transaction.
  updateTransactionCategory: function (id, category_id) {
    return request(`/api/transactions/${id}/category`, {
      method: 'PATCH',
      body: {category_id},
    });
  },

  // Delete a transaction.
  deleteTransaction: function (id) {
    return request(`/api/transactions/${id}`, {method: 'DELETE', body: {}});
  },
  
  // Return total spending for recent months.
  monthlyTotals: function () {
    return request('/api/analytics/monthly-totals');
  },

  // Return category spending for an optional activity month.
  categorySpending: function (month) {
    let path = '/api/analytics/category-spending';
    if (month) {
      path += '?month=' + encodeURIComponent(month);
    }
    return request(path);
  },

  // Return budget usage statistics for a selected month.
  budgetUsage: function (month) {
    return request('/api/analytics/budget-usage?month=' + encodeURIComponent(month));
  },

  // Return income, expense, and transfer totals for a selected month.
  cashFlow: function (month) {
    return request('/api/analytics/cash-flow?month=' + encodeURIComponent(month));
  },

  // Return the users current Plaid connection status.
  plaidStatus: function () {
    return request('/api/plaid/status');
  },

  // Request a Plaid Link token from the backend.
  plaidLinkToken: function () {
    return request('/api/plaid/link-token', {method: 'POST', body: {}});
  },

  // Exchange a Plaid public token for a persistent backend connection.
  plaidExchange: function (public_token, institution_name) {
    return request('/api/plaid/exchange', {method: 'POST', body: {public_token, institution_name}});
  },

  // Synchronize Plaid transactions with the local database.
  plaidSync: function () {
    return request('/api/plaid/sync', {method: 'POST', body: {}});
  },
};