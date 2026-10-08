import express from 'express';
import {newId} from '../utils/id.js';
import {getDb} from '../db/connection.js';
import {merchantOverrideSchema} from '../validation/schemas.js';
import {normalizeMerchantKey} from '../lib/categorization.js';

const router = express.Router();

// Return the application's master categories.
router.get('/', async function (req, res, next) {
  try {
    // Check whether only categories that support budgeting were requested.
    const budgetableOnly = req.query.budgetable === 'true';

    const db = getDb();

    // Build the category query.
    let sql = `SELECT id, display_name, kind, budgetable, sort_order, description FROM master_categories`;

    // Limit the results to budgetable categories when requested.
    if (budgetableOnly) {
      sql += ' WHERE budgetable = 1';
    }
    sql += ' ORDER BY sort_order ASC';
    const rows = await db.all(sql);

    return res.json(rows.map(function (row) {
      return {...row, budgetable: Boolean(row.budgetable)};
    }));
  } catch (e) {
    return next(e);
  }
});

// Return all merchant category rules created by the current user.
router.get('/overrides', async function (req, res, next) {
  try {
    const db = getDb();
    const rows = await db.all(
      `SELECT mo.id, mo.merchant_label, mo.merchant_key, mo.category_id,
              mc.display_name AS category, mc.kind,
              mo.created_at, mo.updated_at
       FROM merchant_overrides mo
       JOIN master_categories mc ON mc.id = mo.category_id
       WHERE mo.user_id = ?
       ORDER BY mo.merchant_label COLLATE NOCASE`,
      [req.user.id]
    );

    return res.json(rows);
  } catch (e) {
    return next(e);
  }
});

// Create or update a merchant category rule.
router.post('/overrides', async function (req, res, next) {
  try {
    const body = merchantOverrideSchema.parse(req.body);

    // Normalize the merchant name so future transactions can be matched consistently.
    const merchantKey = normalizeMerchantKey(body.merchant);
    if (!merchantKey) {
      return res.status(400).json({error: 'Merchant is required'});
    }

    const db = getDb();
    const category = await db.get(
      'SELECT id, display_name FROM master_categories WHERE id = ?',
      [body.category_id]
    );

    if (!category) {
      return res.status(400).json({error: 'Unknown category'});
    }

    const now = new Date().toISOString();

    // Check whether this merchant already has a rule for the current user.
    const existing = await db.get(
      'SELECT id FROM merchant_overrides WHERE user_id = ? AND merchant_key = ?',
      [req.user.id, merchantKey]
    );

    let id = newId();
    let responseStatus = 201;

    // Reuse the existing rule ID when updating an existing merchant rule.
    if (existing) {
      id = existing.id;
      responseStatus = 200;
    }

    await db.run(
      `INSERT INTO merchant_overrides (id, user_id, merchant_key, merchant_label, category_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, merchant_key) DO UPDATE SET
         merchant_label = excluded.merchant_label,
         category_id = excluded.category_id,
         updated_at = excluded.updated_at`,
      [id, req.user.id, merchantKey, body.merchant.trim(), category.id, now, now]
    );

    // Apply the merchant rule to matching transactions unless the user manually changed their category.
    await db.run(
      `UPDATE transactions
       SET category_id = ?, category_source = 'merchant_override', updated_at = ?
       WHERE user_id = ? AND merchant_key = ? AND category_source != 'user_override'`,
      [category.id, now, req.user.id, merchantKey]
    );

    // Return the created or updated merchant rule.
    return res.status(responseStatus).json({
      id,
      merchant_label: body.merchant.trim(),
      merchant_key: merchantKey,
      category_id: category.id,
      category: category.display_name,
    });
  } catch (e) {
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid input', details: e.errors});
    }

    return next(e);
  }
});

router.delete('/overrides/:id', async function (req, res, next) {
  try {
    const db = getDb();

    // Delete the rule only if it belongs to the current user.
    const result = await db.run(
      'DELETE FROM merchant_overrides WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );

    if (result.changes === 0) {
      return res.status(404).json({error: 'Not found'});
    }

    return res.json({ok: true});
  } catch (e) {
    return next(e);
  }
});

export default router;