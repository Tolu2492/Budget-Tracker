import express from 'express';
import {newId} from '../utils/id.js';
import {getDb} from '../db/connection.js';
import {budgetCreateSchema, budgetUpdateSchema, monthQuerySchema} from '../validation/schemas.js';

const router = express.Router();

function centsFromAmount(amount) {
  return Math.round(Number(amount) * 100);
}

function amountFromCents(cents) {
  return Number(cents || 0) / 100;
}

// Retrieve a category only if it can be used for budgeting.
async function requireBudgetableCategory(db, categoryId) {
  const category = await db.get(
    `SELECT id, display_name FROM master_categories WHERE id = ? AND budgetable = 1`,
    [categoryId]
  );

  return category;
}

router.get('/', async function (req, res, next) {
  try {
    const {month} = monthQuerySchema.parse(req.query);
    const db = getDb();
    const params = [req.user.id];
    let monthSql = '';

    // Add a month condition when a specific month is requested.
    if (month) {
      monthSql = ' AND b.month = ?';
      params.push(month);
    }

    const rows = await db.all(
      `SELECT b.id, b.month, b.category_id, mc.display_name AS category,
              b.amount_cents, b.created_at, b.updated_at
       FROM budgets b
       JOIN master_categories mc ON mc.id = b.category_id
       WHERE b.user_id = ?${monthSql}
       ORDER BY b.month DESC, mc.sort_order ASC`,
      params
    );

    // Convert each stored budget amount from cents into dollars.
    return res.json(rows.map(function (row) {
      return {...row, amount: amountFromCents(row.amount_cents)};
    }));
  } catch (e) {
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid query', details: e.errors});
    }

    return next(e);
  }
});

// Create a new monthly budget.
router.post('/', async function (req, res, next) {
  try {
    const body = budgetCreateSchema.parse(req.body);
    const db = getDb();

    // Confirm that the selected category supports budgeting.
    const category = await requireBudgetableCategory(db, body.category_id);

    if (!category) {
      return res.status(400).json({error: 'Choose a budgetable category'});
    }

    const id = newId();
    const now = new Date().toISOString();

    // Store the new budget using cents for the monetary value.
    await db.run(
      `INSERT INTO budgets (id, user_id, month, category_id, amount_cents, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, req.user.id, body.month, category.id, centsFromAmount(body.amount), now, now]
    );

    // Return the newly created budget.
    return res.status(201).json({
      id,
      month: body.month,
      category_id: category.id,
      category: category.display_name,
      amount: body.amount,
      created_at: now,
      updated_at: now,
    });
  } catch (e) {
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid input', details: e.errors});
    }

    // Convert the thrown error into a string for database error checks.
    const message = String(e?.message || e);

    // Prevent duplicate budgets for the same month and category.
    if (message.includes('UNIQUE')) {
      return res.status(409).json({error: 'Budget already exists for that month/category'});
    }

    return next(e);
  }
});

// Update an existing budget owned by the current user.
router.put('/:id', async function (req, res, next) {
  try {
    const body = budgetUpdateSchema.parse(req.body);
    const db = getDb();

    const existing = await db.get(
      'SELECT * FROM budgets WHERE id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );

    if (!existing) {
      return res.status(404).json({error: 'Not found'});
    }

    // Keep the existing category unless a replacement is supplied.
    let categoryId = existing.category_id;

    if (body.category_id !== undefined) {
      // Verify that the replacement category can be used for budgeting.
      const category = await requireBudgetableCategory(db, body.category_id);

      if (!category) {
        return res.status(400).json({error: 'Choose a budgetable category'});
      }

      categoryId = category.id;
    }

    // Keep the existing month unless a replacement month is supplied.
    const month = body.month ?? existing.month;

    // Keep the existing amount unless a replacement amount is supplied.
    let amountCents = existing.amount_cents;

    if (body.amount !== undefined) {
      amountCents = centsFromAmount(body.amount);
    }

    const now = new Date().toISOString();

    // Save the updated budget values.
    await db.run(
      `UPDATE budgets SET month = ?, category_id = ?, amount_cents = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [month, categoryId, amountCents, now, req.params.id, req.user.id]
    );

    const category = await db.get(
      'SELECT display_name FROM master_categories WHERE id = ?',
      [categoryId]
    );

    return res.json({
      id: req.params.id,
      month,
      category_id: categoryId,
      category: category.display_name,
      amount: amountFromCents(amountCents),
      updated_at: now,
    });
  } catch (e) {
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid input', details: e.errors});
    }
    const message = String(e?.message || e);

    if (message.includes('UNIQUE')) {
      return res.status(409).json({error: 'Budget already exists for that month/category'});
    }

    return next(e);
  }
});

// Delete a budget owned by the current user.
router.delete('/:id', async function (req, res, next) {
  try {
    const db = getDb();

    // Delete the requested budget only if it belongs to the current user.
    const result = await db.run(
      'DELETE FROM budgets WHERE id = ? AND user_id = ?',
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