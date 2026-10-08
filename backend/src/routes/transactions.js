import express from 'express';
import {newId} from '../utils/id.js';
import {getDb} from '../db/connection.js';
import {normalizeMerchantKey} from '../lib/categorization.js';
import {
  txCreateSchema,
  txCategoryUpdateSchema,
  paginationSchema,
  monthQuerySchema,
} from '../validation/schemas.js';

const router = express.Router();

function centsFromAmount(amount) {
  return Math.round(Number(amount) * 100);
}
function amountFromCents(cents) {
  return Number(cents || 0) / 100;
}

async function getCategory(db, categoryId) {
  return db.get(
    `SELECT id, display_name, kind, budgetable FROM master_categories WHERE id = ?`,
    [categoryId]
  );
}

// Convert a transaction database row into the API response format.
function rowToTransaction(row) {
  return {
    ...row,
    amount: amountFromCents(row.amount_cents),
    budgetable: Boolean(row.budgetable),
  };
}

// Return the current user's transactions with optional month and category filters.
router.get('/', async function (req, res, next) {
  try {
    const {limit, offset} = paginationSchema.parse(req.query);
    const {month} = monthQuerySchema.parse(req.query);
    let categoryId = '';

    // Read and trim the optional category filter.
    if (typeof req.query.categoryId === 'string') {
      categoryId = req.query.categoryId.trim();
    }

    if (categoryId.length > 80) {
      return res.status(400).json({error: 'Invalid category filter'});
    }

    const db = getDb();
    const filters = [];
    const params = [req.user.id];
    // Add the selected activity month to the transaction filters.
    if (month) {
      filters.push('substr(t.date, 1, 7) = ?');
      params.push(month);
    }
    // Add the selected category to the transaction filters.
    if (categoryId) {
      filters.push('t.category_id = ?');
      params.push(categoryId);
    }
    let whereExtra = '';
    // Combine all optional filters into the transaction query.
    if (filters.length > 0) {
      whereExtra = ' AND ' + filters.join(' AND ');
    }

    // Retrieve the matching transactions and category information.
    const rows = await db.all(
      `SELECT t.id, t.date, t.name, t.merchant_name, t.merchant_key,
              t.category_id, mc.display_name AS category, mc.kind AS category_kind,
              mc.budgetable, t.amount_cents, t.source, t.category_source,
              t.plaid_primary, t.plaid_detailed, t.plaid_confidence,
              t.plaid_category_version, t.created_at, t.updated_at
       FROM transactions t
       JOIN master_categories mc ON mc.id = t.category_id
       WHERE t.user_id = ?${whereExtra}
       ORDER BY t.date DESC, t.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    // Count all matching transactions for pagination.
    const totalRow = await db.get(
      `SELECT COUNT(*) AS count
       FROM transactions t
       WHERE t.user_id = ?${whereExtra}`,
      params
    );

    // Return the paginated transaction results.
    return res.json({
      total: totalRow.count,
      items: rows.map(rowToTransaction),
      limit,
      offset,
    });
  } catch (e) {
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid query', details: e.errors});
    }

    return next(e);
  }
});

// Create a new manual transaction.
router.post('/', async function (req, res, next) {
  try {
    const body = txCreateSchema.parse(req.body);
    const db = getDb();
    const category = await getCategory(db, body.category_id);
    if (!category) {
      return res.status(400).json({error: 'Unknown category'});
    }

    const id = newId();
    const now = new Date().toISOString();
    const merchantKey = normalizeMerchantKey(body.name);

    // Store the manually entered transaction.
    await db.run(
      `INSERT INTO transactions (
         id, user_id, date, name, merchant_name, merchant_key, category_id,
         amount_cents, source, category_source, external_id,
         plaid_primary, plaid_detailed, plaid_confidence, plaid_category_version,
         created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'manual', 'manual', NULL, NULL, NULL, NULL, NULL, ?, ?)`,
      [
        id,
        req.user.id,
        body.date,
        body.name,
        body.name,
        merchantKey,
        category.id,
        centsFromAmount(body.amount),
        now,
        now,
      ]
    );

    // Return the newly created transaction.
    return res.status(201).json({
      id,
      ...body,
      category: category.display_name,
      category_kind: category.kind,
      budgetable: Boolean(category.budgetable),
      merchant_name: body.name,
      source: 'manual',
      category_source: 'manual',
      created_at: now,
      updated_at: now,
    });
  } catch (e) {
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid input', details: e.errors});
    }

    return next(e);
  }
});

// Change the category assigned to an existing transaction.
router.patch('/:id/category', async function (req, res, next) {
  try {
    const body = txCategoryUpdateSchema.parse(req.body);
    const db = getDb();

    // Verify that the transaction exists and belongs to the current user.
    const tx = await db.get(
      `SELECT id FROM transactions WHERE id = ? AND user_id = ?`,
      [req.params.id, req.user.id]
    );
    if (!tx) {
      return res.status(404).json({error: 'Transaction not found'});
    }

    const category = await getCategory(db, body.category_id);
    if (!category) {
      return res.status(400).json({error: 'Unknown category'});
    }
    const now = new Date().toISOString();

    // Store the category change as a user override.
    await db.run(
      `UPDATE transactions
       SET category_id = ?, category_source = 'user_override', updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [category.id, now, req.params.id, req.user.id]
    );

    // Return the updated category information.
    return res.json({
      ok: true,
      category_id: category.id,
      category: category.display_name,
      category_kind: category.kind,
      budgetable: Boolean(category.budgetable),
      category_source: 'user_override',
    });
  } catch (e) {
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid input', details: e.errors});
    }

    return next(e);
  }
});

// Delete a transaction owned by the current user.
router.delete('/:id', async function (req, res, next) {
  try {
    const db = getDb();
    // Delete the transaction only if it belongs to the current user.
    const result = await db.run(
      'DELETE FROM transactions WHERE id = ? AND user_id = ?',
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