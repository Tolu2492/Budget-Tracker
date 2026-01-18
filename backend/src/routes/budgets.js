import express from 'express';
import {nanoid} from 'nanoid';
import {getDb} from '../db/connection.js';
import {budgetCreateSchema, budgetUpdateSchema, monthQuerySchema} from '../validation/schemas.js';

const router = express.Router();
//helper functions to convert between amount and cents
function centsFromAmount(amount) {return Math.round(Number(amount) * 100);}
function amountFromCents(cents) {return cents / 100;}
//get budgets filtered by month if provided
router.get('/', async (req, res, next) => {
  try {
    const {month} = monthQuerySchema.parse(req.query);
    const db = getDb();
    //fetch budgets 
    let whereMonth = '';
    let params = [req.user.id];

    if (month) {
      whereMonth = ' AND month = ?';
      params.push(month);
    }

    const rows = await db.all(
      `SELECT id, month, name, amount_cents, category, created_at, updated_at
      FROM budgets
      WHERE user_id = ?${whereMonth}
      ORDER BY month DESC, category ASC`,
      params
    );

    //map to output format
    res.json(rows.map(r => ({...r, name: r.category, amount: amountFromCents(r.amount_cents)})));
  } 
  catch (e) {
    if (e?.name === 'ZodError') return res.status(400).json({error: 'Invalid query', details: e.errors});
    next(e);
  }
});
//create new budget
router.post('/', async (req, res, next) => {
  try {
    const body = budgetCreateSchema.parse(req.body);
    const db = getDb();
    const id = nanoid();
    const now = new Date().toISOString();
    //insert budget
    await db.run(
      `INSERT INTO budgets (id, user_id, month, name, amount_cents, category, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, req.user.id, body.month, body.category, centsFromAmount(body.amount), body.category, now, now]
    );
    //return created budget
    res.status(201).json({id, month: body.month, category: body.category, name: body.category, amount: body.amount, created_at: now, updated_at: now});
  } 
  catch (e) {
    //handle validation errors
    if (e?.name === 'ZodError') return res.status(400).json({error: 'Invalid input', details: e.errors});
    const msg = String(e?.message || e);
    //handle unique constraint violation
    if (msg.includes('UNIQUE')) return res.status(409).json({error: 'Budget already exists for that month/category'});
    next(e);
  }
});

//update existing budget
router.put('/:id', async (req, res, next) => {
  try {
    const body = budgetUpdateSchema.parse(req.body);
    const db = getDb();
    //fetch existing budget
    const existing = await db.get('SELECT * FROM budgets WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!existing) return res.status(404).json({error: 'Not found'});
    //apply partial updates
    const patch = {};
    //month
    if (body.month !== undefined && body.month !== null) {
      patch.month = body.month;
    } 
    else {
      patch.month = existing.month;
    }
    //category
    if (body.category !== undefined && body.category !== null) {
      patch.category = body.category;
    } 
    else {
      patch.category = existing.category;
    }
    //amount
    if (body.amount !== undefined) {
      patch.amount_cents = centsFromAmount(body.amount);
    } 
    else {
      patch.amount_cents = existing.amount_cents;
    }

    const now = new Date().toISOString();
    //update budget
    await db.run(
      `UPDATE budgets SET month = ?, category = ?, name = ?, amount_cents = ?, updated_at = ?
       WHERE id = ? AND user_id = ?`,
      [patch.month, patch.category, patch.category, patch.amount_cents, now, req.params.id, req.user.id]
    );
    //return updated budget
    res.json({id: req.params.id, month: patch.month, category: patch.category, name: patch.category, amount: patch.amount_cents / 100, updated_at: now});
  } 
  catch (e) {
    if (e?.name === 'ZodError') return res.status(400).json({error: 'Invalid input', details: e.errors});
    next(e);
  }
});
//delete budget
router.delete('/:id', async (req, res, next) => {
  try {
    const db = getDb();
    const result = await db.run('DELETE FROM budgets WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    //check if anything was deleted
    if (result.changes === 0) return res.status(404).json({error: 'Not found'});
    res.json({ok: true});
  } 
  catch (e) {
    next(e);
  }
});

export default router;
