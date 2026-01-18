/*
 Analytics endpoints used by the dashboard
 Budgets represent SPEND limits (outflows) so only count amount_cents > 0.
 Credits/refunds (amount_cents < 0) remain visible in transactions but are excluded from analytics
 */
import express from 'express';
import {getDb} from '../db/connection.js';
import {monthQuerySchema} from '../validation/schemas.js';

const router = express.Router();
//helper to convert cents to dollars
function centsToDollars(cents) {
  return Number((cents || 0) / 100);
}

function isZodError(e) {
  return e && e.name === 'ZodError';
}
//monthly total analytics for past 6 months
router.get('/monthly-totals', async function (req, res, next) {
  try {
    const db = getDb();

    const rows = await db.all(
      `
      SELECT substr(date, 1, 7) AS month,
             COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM transactions
      WHERE user_id = ? AND amount_cents > 0
      GROUP BY substr(date, 1, 7)
      ORDER BY month DESC
      LIMIT 6
      `,
      [req.user.id]
    );
    //reverse to chronological order
    rows.reverse();
    //map to output format
    const out = rows.map(function (r) {
      return {month: r.month, total: centsToDollars(r.total_cents)};
    });
    return res.json(out);
  } catch (e) {
    return next(e);
  }
});

//category spending analytics
router.get('/category-spending', async function (req, res, next) {
  try {
    const parsed = monthQuerySchema.parse(req.query);
    const month = parsed.month;

    const db = getDb();
    const sqlNoMonth = `
      SELECT category, COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM transactions
      WHERE user_id = ? AND amount_cents > 0
      GROUP BY category
      ORDER BY total_cents DESC
    `;
    //different SQL if month filter provided
    const sqlWithMonth = `
      SELECT category, COALESCE(SUM(amount_cents), 0) AS total_cents
      FROM transactions
      WHERE user_id = ?
        AND substr(date, 1, 7) = ?
        AND amount_cents > 0
      GROUP BY category
      ORDER BY total_cents DESC
    `;
    let rows;
    if (month) {
      rows = await db.all(sqlWithMonth, [req.user.id, month]);
    } else {
      rows = await db.all(sqlNoMonth, [req.user.id]);
    }
    //map to output format
    const out = rows.map(function (r) {
      return {category: r.category, total: centsToDollars(r.total_cents)};
    });

    return res.json(out);
  } 
  catch (e) {
    //handle validation error
    if (isZodError(e)) {
      return res.status(400).json({error: 'Invalid query', details: e.errors});
    }
    return next(e);
  }
});

//budget usage analytics for given month
router.get('/budget-usage', async function (req, res, next) {
  try {
    const parsed = monthQuerySchema.parse(req.query);
    const month = parsed.month;
    //month is required for this endpoint
    if (!month) {
      return res.status(400).json({error: 'month is required (YYYY-MM)'});
    }

    const db = getDb();
    const budgets = await db.all(
      `
      SELECT id, category, amount_cents AS budget_cents
      FROM budgets
      WHERE user_id = ? AND month = ?
      `,
      [req.user.id, month]
    );
    const spentRows = await db.all(
      `
      SELECT category, COALESCE(SUM(amount_cents), 0) AS spent_cents
      FROM transactions
      WHERE user_id = ?
        AND substr(date, 1, 7) = ?
        AND amount_cents > 0
      GROUP BY category
      `,
      [req.user.id, month]
    );
    //map spent amounts by category
    const spentByCategory = new Map();
    spentRows.forEach(function (r) {
      spentByCategory.set(r.category, r.spent_cents || 0);
    });
    //build output with usage percentages
    const out = budgets.map(function (b) {
      const spentCents = spentByCategory.get(b.category) || 0;
      const budgetCents = b.budget_cents || 0;
      let usagePct = 0;
      if (budgetCents > 0) {
        usagePct = spentCents / budgetCents;
        if (usagePct > 1) {
          usagePct = 1;
        }
      }
      //map to output format
      return {
        budget_id: b.id,
        category: b.category,
        budget: centsToDollars(budgetCents),
        spent: centsToDollars(spentCents),
        remaining: centsToDollars(budgetCents - spentCents),
        usagePct: usagePct,
      };
    });
    return res.json(out);
  } 
  catch (e) {
    if (isZodError(e)) {
      return res.status(400).json({error: 'Invalid query', details: e.errors});
    }
    return next(e);
  }
});

export default router;
