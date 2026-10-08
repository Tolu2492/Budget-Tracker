import express from 'express';
import {getDb} from '../db/connection.js';
import {monthQuerySchema} from '../validation/schemas.js';

const router = express.Router();

function dollars(cents) {
  return Number(cents || 0) / 100;
}

function nonnegative(cents) {
  return Math.max(0, Number(cents || 0));
}

// Return total expense spending for the six most recent months with activity.
router.get('/monthly-totals', async function (req, res, next) {
  try {
    const db = getDb();

    // Sum positive expense transactions by month.
    const rows = await db.all(
      `SELECT substr(t.date, 1, 7) AS month,
              COALESCE(SUM(t.amount_cents), 0) AS total_cents
       FROM transactions t
       JOIN master_categories mc ON mc.id = t.category_id
       WHERE t.user_id = ? AND mc.kind = 'expense' AND t.amount_cents > 0
       GROUP BY substr(t.date, 1, 7)
       ORDER BY month DESC
       LIMIT 6`,
      [req.user.id]
    );

    // Reverse results so they are returned from oldest month to newest month.
    rows.reverse();

    return res.json(rows.map(function (row) {
      return {month: row.month, total: dollars(nonnegative(row.total_cents))};
    }));
  } catch (e) {
    return next(e);
  }
});

// Return expense spending grouped by category for an optional month.
router.get('/category-spending', async function (req, res, next) {
  try {
    const {month} = monthQuerySchema.parse(req.query);

    const db = getDb();
    const params = [req.user.id];
    let monthSql = '';

    // Add a month filter when one is provided.
    if (month) {
      monthSql = ' AND substr(t.date, 1, 7) = ?';
      params.push(month);
    }

    // Sum positive expense transactions by category.
    const rows = await db.all(
      `SELECT t.category_id, mc.display_name AS category,
              COALESCE(SUM(t.amount_cents), 0) AS total_cents
       FROM transactions t
       JOIN master_categories mc ON mc.id = t.category_id
       WHERE t.user_id = ? AND mc.kind = 'expense' AND t.amount_cents > 0${monthSql}
       GROUP BY t.category_id, mc.display_name, mc.sort_order
       HAVING SUM(t.amount_cents) > 0
       ORDER BY total_cents DESC`,
      params
    );

    // Return each category with its ID, name, and dollar total.
    return res.json(rows.map(function (row) {
      return {
        category_id: row.category_id,
        category: row.category,
        total: dollars(nonnegative(row.total_cents)),
      };
    }));
  } catch (e) {
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid query', details: e.errors});
    }
    return next(e);
  }
});

// Return budget usage details for each category in the selected month.
router.get('/budget-usage', async function (req, res, next) {
  try {
    const {month} = monthQuerySchema.parse(req.query);
    if (!month) {
      return res.status(400).json({error: 'month is required (YYYY-MM)'});
    }

    const db = getDb();

    // Retrieve user budgets for the selected month.
    const budgets = await db.all(
      `SELECT b.id, b.category_id, mc.display_name AS category, mc.sort_order,
              b.amount_cents AS budget_cents
       FROM budgets b
       JOIN master_categories mc ON mc.id = b.category_id
       WHERE b.user_id = ? AND b.month = ?
       ORDER BY mc.sort_order`,
      [req.user.id, month]
    );

    // Calculate how much was spent in each expense category for selected month.
    const spentRows = await db.all(
      `SELECT t.category_id, COALESCE(SUM(t.amount_cents), 0) AS spent_cents
       FROM transactions t
       JOIN master_categories mc ON mc.id = t.category_id
       WHERE t.user_id = ?
         AND substr(t.date, 1, 7) = ?
         AND mc.kind = 'expense'
         AND t.amount_cents > 0
       GROUP BY t.category_id`,
      [req.user.id, month]
    );

    // Store spending totals by category ID for quick lookup.
    const spentByCategory = new Map();
    spentRows.forEach(function (row) {
      spentByCategory.set(row.category_id, nonnegative(row.spent_cents));
    });

    // Combine each budget with its spending, remaining amount, and usage percentage.
    return res.json(budgets.map(function (budget) {
      const spentCents = spentByCategory.get(budget.category_id) || 0;
      const budgetCents = budget.budget_cents || 0;
      let usagePct = 0;
      if (budgetCents > 0) {
        usagePct = spentCents / budgetCents;
      }

      return {
        budget_id: budget.id,
        category_id: budget.category_id,
        category: budget.category,
        budget: dollars(budgetCents),
        spent: dollars(spentCents),
        remaining: dollars(budgetCents - spentCents),
        usagePct,
      };
    }));
  } catch (e) {
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid query', details: e.errors});
    }

    return next(e);
  }
});

// Return the users income, expenses, and transfers for the selected month.
router.get('/cash-flow', async function (req, res, next) {
  try {
    const {month} = monthQuerySchema.parse(req.query);

    if (!month) {
      return res.status(400).json({error: 'month is required (YYYY-MM)'});
    }

    const db = getDb();

    // Calculate expense, income, and transfer totals in one query.
    const row = await db.get(
      `SELECT
         COALESCE(SUM(CASE WHEN mc.kind = 'expense' AND t.amount_cents > 0 THEN t.amount_cents ELSE 0 END), 0) AS expense_cents,
         COALESCE(SUM(CASE WHEN mc.kind = 'income' THEN ABS(t.amount_cents) ELSE 0 END), 0) AS income_cents,
         COALESCE(SUM(CASE WHEN mc.kind = 'transfer' THEN ABS(t.amount_cents) ELSE 0 END), 0) AS transfer_cents
       FROM transactions t
       JOIN master_categories mc ON mc.id = t.category_id
       WHERE t.user_id = ? AND substr(t.date, 1, 7) = ?`,
      [req.user.id, month]
    );

    return res.json({
      month,
      expenses: dollars(row.expense_cents),
      income: dollars(row.income_cents),
      transfers: dollars(row.transfer_cents),
    });
  } catch (e) {
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid query', details: e.errors});
    }
    return next(e);
  }
});

export default router;