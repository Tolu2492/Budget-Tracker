import express from 'express';
import {nanoid} from 'nanoid';
import {getDb} from '../db/connection.js';
import {txCreateSchema, paginationSchema, monthQuerySchema} from '../validation/schemas.js';

const router = express.Router();
//helper functions to convert between amount and cents
function centsFromAmount(amount) {return Math.round(Number(amount) * 100);}
function amountFromCents(cents) {return cents / 100;}

router.get('/', async (req, res, next) => {
  try {
    const {limit, offset} = paginationSchema.parse(req.query);
    const {month} = monthQuerySchema.parse(req.query);
    const db = getDb();

    let whereMonth = "";
    let params = [];
    params.push(req.user.id);
    //add month filter if provided
    if (month) {
      whereMonth = "AND substr(date,1,7) = ?";
      params.push(month);
    }
    params.push(limit);
    params.push(offset);

    //fetch transactions with optional month filter
    const rows = await db.all(
      `SELECT id, date, name, category, amount_cents, source, created_at
       FROM transactions
       WHERE user_id = ? ${whereMonth}
       ORDER BY date DESC, created_at DESC
       LIMIT ? OFFSET ?`,
      params
    );
    //get total count for pages
    let countParams = [];
    countParams.push(req.user.id);
    if (month) {
      countParams.push(month);
    }
    const totalRow = await db.get(
      `SELECT COUNT(*) as count
      FROM transactions
      WHERE user_id = ? ${whereMonth}`,
      countParams
    );

    //return paginated results
    res.json({
      total: totalRow.count,
      items: rows.map(r => ({...r, amount: amountFromCents(r.amount_cents)})),
      limit, offset
    });
  } 
  catch (e) {
    if (e?.name === 'ZodError') return res.status(400).json({error: 'Invalid query', details: e.errors});
    next(e);
  }
});
//create new transaction
router.post('/', async (req, res, next) => {
  try {
    const body = txCreateSchema.parse(req.body);
    const db = getDb();
    const id = nanoid();
    const now = new Date().toISOString();
    //insert transaction
    await db.run(
      `INSERT INTO transactions (id, user_id, date, name, category, amount_cents, source, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 'manual', ?)`,
      [id, req.user.id, body.date, body.name, body.category, centsFromAmount(body.amount), now]
    );
    //return created transaction
    res.status(201).json({id, ...body, source: 'manual', created_at: now});
  }
  catch (e) {
    if (e?.name === 'ZodError') return res.status(400).json({error: 'Invalid input', details: e.errors});
    next(e);
  }
});
//delete transaction
router.delete('/:id', async (req, res, next) => {
  try {
    const db = getDb();
    const result = await db.run('DELETE FROM transactions WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    //check if any row was deleted
    if (result.changes === 0) return res.status(404).json({error: 'Not found'});
    res.json({ok: true});
  } 
  catch (e) {
    next(e);
  }
});
//import mock transactions for testing
router.post('/import/mock', async (req, res, next) => {
  try {
    const db = getDb();
    const isoNow = new Date().toISOString();
    //sample transactions
    const sample = [
      {date: '2026-01-02', name: 'Publix', category: 'Groceries', amount: 54.23},
      {date: '2026-01-03', name: 'Chipotle', category: 'Dining', amount: 13.48},
      {date: '2026-01-04', name: 'Shell Gas', category: 'Transport', amount: 42.11},
      {date: '2026-01-06', name: 'Spotify', category: 'Subscriptions', amount: 11.99},
      {date: '2026-01-07', name: 'Amazon', category: 'Shopping', amount: 27.62},
    ];
    //insert sample transactions
    for (const tx of sample) {
      await db.run(
        `INSERT INTO transactions (id, user_id, date, name, category, amount_cents, source, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 'mock', ?)`,
        [nanoid(), req.user.id, tx.date, tx.name, tx.category, Math.round(tx.amount * 100), isoNow]
      );
    }
    res.json({ok: true, imported: sample.length});
  } 
  catch (e) {
    next(e);
  }
});

export default router;
