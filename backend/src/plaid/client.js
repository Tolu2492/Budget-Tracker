
//Plaid client factory + feature flag.
import 'dotenv/config';
import {Configuration, PlaidApi, PlaidEnvironments} from 'plaid';

let cachedClient = null;

export function plaidEnabled() {
  return process.env.PLAID_ENABLED === 'true';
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

  let env = process.env.PLAID_ENV;
  if (!env) {
    env = 'sandbox';
  }
  env = env.toLowerCase();
  
  //for invalid env values default to sandbox
  let basePath = PlaidEnvironments[env];
  if (!basePath) {
    basePath = PlaidEnvironments.sandbox;
  }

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
