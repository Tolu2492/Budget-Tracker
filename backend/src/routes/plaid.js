import express from 'express';
import {nanoid} from 'nanoid';
import {getDb} from '../db/connection.js';
import {plaidEnabled, getPlaidClient} from '../plaid/client.js';

const router = express.Router();
//get plaid link status
router.get('/status', async (req, res, next) => {
  try {
    const db = getDb();
    //fetch most recent linked
    const item = await db.get(
      'SELECT institution_name, created_at FROM plaid_items WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
      [req.user.id]
    );
    //return status
    res.json({enabled: plaidEnabled(), linked: !!item, item});
  } 
  catch (e) {next(e);}
});

//create link_token
router.post('/link-token', async (req, res, next) => {
  try {
    //check if plaid enabled
    if (!plaidEnabled()) {
      return res.status(501).json({error: 'Plaid disabled. Set PLAID_ENABLED=true and provide keys.'});
    }
    const client = getPlaidClient();
    //create link token
    const response = await client.linkTokenCreate({
      user: {client_user_id: req.user.id},
      client_name: 'Budget Tracker',
      products: ['transactions'],
      country_codes: ['US'],
      language: 'en',
      redirect_uri: process.env.PLAID_REDIRECT_URI || undefined,
      transactions: {days_requested: 90},
    });
    res.json({link_token: response.data.link_token});
  } 
  catch (e) {
    next(e);
  }
});

//exchange public_token for access_token
router.post('/exchange', async (req, res, next) => {
  try {
    if (!plaidEnabled()) {
      return res.status(501).json({error: 'Plaid disabled. Set PLAID_ENABLED=true and provide keys.'});
    }
    const {public_token, institution_name} = req.body || {};
    if (!public_token) return res.status(400).json({error: 'public_token required'});

    const client = getPlaidClient();
    const exchange = await client.itemPublicTokenExchange({public_token});
    //store access_token and item_id
    const access_token = exchange.data.access_token;
    const item_id = exchange.data.item_id;

    const db = getDb();
    const now = new Date().toISOString();
    const existing = await db.get('SELECT id FROM plaid_items WHERE user_id = ?', [req.user.id]);
    //insert or update
    if (existing) {
      await db.run(
        `UPDATE plaid_items
         SET access_token = ?, item_id = ?, institution_name = ?, created_at = ?, cursor = NULL
         WHERE user_id = ?`,
        [access_token, item_id, institution_name || null, now, req.user.id]
      );
    } 
    else {
      await db.run(
        `INSERT INTO plaid_items (id, user_id, access_token, item_id, institution_name, created_at, cursor)
         VALUES (?, ?, ?, ?, ?, ?, NULL)`,
        [nanoid(), req.user.id, access_token, item_id, institution_name || null, now]
      );
    }

    res.json({ok: true, item_id});
  } 
  catch (e) {
    next(e); 
  }
});

//sync transactions
router.post('/sync', async (req, res, next) => {
  try {
    if (!plaidEnabled()) {
      return res.status(501).json({error: 'Plaid disabled. Set PLAID_ENABLED=true and provide keys.'});
    }

    const client = getPlaidClient();
    const db = getDb();
    //fetch most recent plaid item
    const item = await db.get(
      'SELECT access_token, cursor FROM plaid_items WHERE user_id = ? ORDER BY created_at DESC LIMIT 1',
      [req.user.id]
    );
    //check if linked
    if (!item) return res.status(400).json({error: 'No Plaid item linked yet.'});

    let cursor = item.cursor || null;
    let added = [];
    let modified = [];
    let removed = [];
    let has_more = true;
    //paginated fetch
    while (has_more) {
      const resp = await client.transactionsSync({
        access_token: item.access_token,
        cursor,
        count: 100,
      });
      //accumulate results
      added = added.concat(resp.data.added || []);
      modified = modified.concat(resp.data.modified || []);
      removed = removed.concat(resp.data.removed || []);
      has_more = resp.data.has_more;
      cursor = resp.data.next_cursor;
    }

    const isoNow = new Date().toISOString();
    //upsert transactions
    const upsertTx = async (tx) => {
      const id = `plaid_${tx.transaction_id}`;
      const date = tx.date;
      const name = tx.name || 'Transaction';
      //determine category
      let category = 'Other';
      if (tx.personal_finance_category) {
        if (tx.personal_finance_category.primary) {
          category = tx.personal_finance_category.primary;
        }
      } 
      else if (tx.category && tx.category.length > 0) {
        category = tx.category[0];
      }
      const amountCents = Math.round(Number(tx.amount || 0) * 100);
      //insert or update transaction
      await db.run(
        `INSERT INTO transactions (id, user_id, date, name, category, amount_cents, source, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'plaid', ?)
        ON CONFLICT(id) DO UPDATE SET
          date = excluded.date,
          name = excluded.name,
          category = excluded.category,
          amount_cents = excluded.amount_cents,
          source = excluded.source`,
        [id, req.user.id, date, name, category, amountCents, isoNow]
      );
    };
    //process added and modified
    for (const tx of added) await upsertTx(tx);
    for (const tx of modified) await upsertTx(tx);
    //process removed
    for (const r of removed) {
      const id = `plaid_${r.transaction_id}`;
      await db.run('DELETE FROM transactions WHERE id = ? AND user_id = ?', [id, req.user.id]);
    }
    //update cursor
    await db.run('UPDATE plaid_items SET cursor = ? WHERE user_id = ?', [cursor, req.user.id]);
    res.json({ok: true, added: added.length, modified: modified.length, removed: removed.length});
  } 
  catch (e) {
    next(e);
  }
});

export default router;
