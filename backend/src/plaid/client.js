
//Plaid client factory + feature flag.
import 'dotenv/config';
import {Configuration, PlaidApi, PlaidEnvironments} from 'plaid';

let cachedClient = null;

export function plaidEnabled() {
  // Plaid is available by default for this app unless it is explicitly disabled.
  return String(process.env.PLAID_ENABLED || 'true').toLowerCase() !== 'false';
}

export function plaidConfigured() {
  return Boolean(process.env.PLAID_CLIENT_ID && process.env.PLAID_SECRET);
}

export function getPlaidClient() {
  if (!plaidEnabled()) {
    return null;
  }
  //return cached client if exists
  if (cachedClient) {
    return cachedClient;
  }

  //check required env vars
  const clientId = process.env.PLAID_CLIENT_ID;
  const secret = process.env.PLAID_SECRET;
  if (!clientId || !secret) {
    throw new Error('Plaid enabled but PLAID_CLIENT_ID / PLAID_SECRET is missing in backend/.env');
  }

  // Bank linking is locked to Plaid Sandbox
  const basePath = PlaidEnvironments.sandbox;

  const configuration = new Configuration({
    basePath: basePath,
    baseOptions: {
      headers: {
        'PLAID-CLIENT-ID': clientId,
        'PLAID-SECRET': secret,
      },
    },
  });

  cachedClient = new PlaidApi(configuration);
  return cachedClient;
}
