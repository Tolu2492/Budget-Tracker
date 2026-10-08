import express from 'express';
import {newId} from '../utils/id.js';
import {getDb} from '../db/connection.js';
import {plaidEnabled, plaidConfigured, getPlaidClient} from '../plaid/client.js';
import {categorizePlaidTransaction} from '../lib/categorization.js';

const router = express.Router();

// Return the current Plaid connection status for the user.
router.get('/status', async function (req, res, next) {
  try {
    const db = getDb();

    const item = await db.get(
      `SELECT institution_name, created_at, updated_at
       FROM plaid_items
       WHERE user_id = ?
       LIMIT 1`,
      [req.user.id]
    );

    // Return Plaid configuration and connection information.
    return res.json({
      enabled: plaidEnabled(),
      configured: plaidConfigured(),
      environment: 'sandbox',
      taxonomy: 'PFCv2',
      linked: Boolean(item),
      item: item || null,
    });
  } catch (e) {
    return next(e);
  }
});

// Create a Plaid Link token for connecting a Sandbox bank account.
router.post('/link-token', async function (req, res, next) {
  try {
    // Prevent bank linking when Plaid has been disabled.
    if (!plaidEnabled()) {
      return res.status(501).json({error: 'Plaid bank linking is disabled'});
    }
    if (!plaidConfigured()) {
      return res.status(503).json({error: 'Plaid Sandbox credentials are not configured'});
    }
    const client = getPlaidClient();

    // Request a Link token configured for the Transactions product.
    const response = await client.linkTokenCreate({
      user: {client_user_id: req.user.id},
      client_name: 'Ledgerly',
      products: ['transactions'],
      country_codes: ['US'],
      language: 'en',
      redirect_uri: process.env.PLAID_REDIRECT_URI || undefined,
      transactions: {days_requested: 90},
    });

    return res.json({link_token: response.data.link_token});
  } catch (e) {
    return next(e);
  }
});

// Exchange a temporary Plaid public token for a persistent access token.
router.post('/exchange', async function (req, res, next) {
  try {
    // Prevent token exchange when Plaid has been disabled.
    if (!plaidEnabled()) {
      return res.status(501).json({error: 'Plaid bank linking is disabled'});
    }
    if (!plaidConfigured()) {
      return res.status(503).json({error: 'Plaid Sandbox credentials are not configured'});
    }

    // Read the public token and institution name returned by Plaid Link.
    const publicToken = req.body?.public_token;
    const institutionName = req.body?.institution_name || null;
    if (!publicToken) {
      return res.status(400).json({error: 'public_token required'});
    }
    const client = getPlaidClient();

    // Exchange the temporary public token for reusable Plaid access token.
    const exchange = await client.itemPublicTokenExchange({public_token: publicToken});

    const accessToken = exchange.data.access_token;
    const itemId = exchange.data.item_id;
    const db = getDb();
    const now = new Date().toISOString();

    // Check whether the user already has a Plaid item stored.
    const existing = await db.get(
      'SELECT id FROM plaid_items WHERE user_id = ?',
      [req.user.id]
    );

    // Replace the existing Plaid connection when one already exists.
    if (existing) {
      await db.run(
        `UPDATE plaid_items
         SET access_token = ?, item_id = ?, institution_name = ?, cursor = NULL, updated_at = ?
         WHERE user_id = ?`,
        [accessToken, itemId, institutionName, now, req.user.id]
      );
    } else {
      // Store the new Plaid connection for the user.
      await db.run(
        `INSERT INTO plaid_items (
           id, user_id, access_token, item_id, institution_name, cursor, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)`,
        [newId(), req.user.id, accessToken, itemId, institutionName, now, now]
      );
    }

    return res.json({ok: true, item_id: itemId});
  } catch (e) {
    return next(e);
  }
});

// Synchronize Plaid transactions into the local transactions table.
router.post('/sync', async function (req, res, next) {
  try {
    if (!plaidEnabled()) {
      return res.status(501).json({error: 'Plaid bank linking is disabled'});
    }
    if (!plaidConfigured()) {
      return res.status(503).json({error: 'Plaid Sandbox credentials are not configured'});
    }

    const db = getDb();
    // Retrieve the user's Plaid access token and previous sync cursor.
    const item = await db.get(
      'SELECT access_token, cursor FROM plaid_items WHERE user_id = ? LIMIT 1',
      [req.user.id]
    );
    if (!item) {
      return res.status(400).json({error: 'No Plaid item linked yet'});
    }

    const client = getPlaidClient();
    let cursor = item.cursor || undefined;
    let hasMore = true;
    const added = [];
    const modified = [];
    const removed = [];

    // Continue requesting pages until Plaid reports that no additional transactions remain.
    while (hasMore) {
      const response = await client.transactionsSync({
        access_token: item.access_token,
        cursor,
        count: 100,
        options: {
          personal_finance_category_version: 'v2',
        },
      });

      added.push(...(response.data.added || []));
      modified.push(...(response.data.modified || []));
      removed.push(...(response.data.removed || []));

      hasMore = Boolean(response.data.has_more);
      cursor = response.data.next_cursor;
    }

    const now = new Date().toISOString();

    // Insert a new Plaid transaction or update an existing one.
    async function upsertPlaidTransaction(tx) {
      const externalId = tx.transaction_id;
      const id = `plaid_${externalId}`;

      // Check whether this Plaid transaction already exists locally.
      const existing = await db.get(
        `SELECT id, category_id, category_source
         FROM transactions
         WHERE user_id = ? AND source = 'plaid' AND external_id = ?`,
        [req.user.id, externalId]
      );

      // Categorize the transaction using merchant rules and Plaid category mappings.
      const classification = await categorizePlaidTransaction(db, req.user.id, tx);

      let categoryId = classification.categoryId;
      let categorySource = classification.categorySource;

      if (existing && existing.category_source === 'user_override') {
        categoryId = existing.category_id;
        categorySource = 'user_override';
      }

      const merchantName = tx.merchant_name || null;
      const merchantKey = classification.merchantKey;
      const pfc = tx.personal_finance_category || null;
      const amountCents = Math.round(Number(tx.amount || 0) * 100);

      await db.run(
        `INSERT INTO transactions (
           id, user_id, date, name, merchant_name, merchant_key, category_id,
           amount_cents, source, category_source, external_id,
           plaid_primary, plaid_detailed, plaid_confidence, plaid_category_version,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'plaid', ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, source, external_id) DO UPDATE SET
           date = excluded.date,
           name = excluded.name,
           merchant_name = excluded.merchant_name,
           merchant_key = excluded.merchant_key,
           category_id = excluded.category_id,
           amount_cents = excluded.amount_cents,
           category_source = excluded.category_source,
           plaid_primary = excluded.plaid_primary,
           plaid_detailed = excluded.plaid_detailed,
           plaid_confidence = excluded.plaid_confidence,
           plaid_category_version = excluded.plaid_category_version,
           updated_at = excluded.updated_at`,
        [
          id,
          req.user.id,
          tx.date,
          tx.name || merchantName || 'Transaction',
          merchantName,
          merchantKey,
          categoryId,
          amountCents,
          categorySource,
          externalId,
          pfc?.primary || null,
          pfc?.detailed || null,
          pfc?.confidence_level || null,
          pfc?.version || 'v2',
          now,
          now,
        ]
      );
    }

    for (const tx of added) {
      await upsertPlaidTransaction(tx);
    }

    for (const tx of modified) {
      await upsertPlaidTransaction(tx);
    }

    for (const tx of removed) {
      await db.run(
        `DELETE FROM transactions WHERE user_id = ? AND source = 'plaid' AND external_id = ?`,
        [req.user.id, tx.transaction_id]
      );
    }

    // Save the latest cursor so the next sync only requests newer changes.
    await db.run(
      'UPDATE plaid_items SET cursor = ?, updated_at = ? WHERE user_id = ?',
      [cursor || null, now, req.user.id]
    );

    // Return a summary of the completed Plaid sync.
    return res.json({
      ok: true,
      taxonomy: 'PFCv2',
      added: added.length,
      modified: modified.length,
      removed: removed.length,
    });
  } catch (e) {
    return next(e);
  }
});

export default router;