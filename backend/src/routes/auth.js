import express from 'express';
import bcrypt from 'bcryptjs';
import {newId} from '../utils/id.js';
import {getDb} from '../db/connection.js';
import {createSession, destroySession} from '../middleware/auth.js';
import {registerSchema, loginSchema} from '../validation/schemas.js';

const router = express.Router();
//user registration route
router.post('/register', async (req, res, next) => {
  try {
    const body = registerSchema.parse(req.body);
    const db = getDb();
    //check if email already in use
    const existing = await db.get('SELECT id FROM users WHERE email = ?', [body.email.toLowerCase()]);
    if (existing) {
      return res.status(409).json({error: 'Email already in use'});
    }
    
    //hash password and insert user
    const hash = await bcrypt.hash(body.password, 12);
    const id = newId();
    await db.run(
      'INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)',
      [id, body.email.toLowerCase(), hash, new Date().toISOString()]
    );
    //create session for new user
    await createSession(res, id);
    res.json({ok: true, user: {id, email: body.email.toLowerCase()}});
  } 
  catch (e) {
    //handle validation errors
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid input', details: e.errors});
    }
    next(e);
  }
});

//user login route
router.post('/login', async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const db = getDb();
    //find user by email
    const user = await db.get('SELECT id, email, password_hash FROM users WHERE email = ?', [body.email.toLowerCase()]);
    if (!user) {
      return res.status(401).json({error: 'Invalid credentials' });
    }
    //compare password hash
    const ok = await bcrypt.compare(body.password, user.password_hash);
    if (!ok) {
      return res.status(401).json({error: 'Invalid credentials' });
    }
    //create session
    await createSession(res, user.id);
    res.json({ok: true, user: {id: user.id, email: user.email}});
  } 
  catch (e) {
    if (e?.name === 'ZodError') {
      return res.status(400).json({error: 'Invalid input', details: e.errors});
    }
    next(e);
  }
});
//user logout route
router.post('/logout', async (req, res, next) => {
  try {
    await destroySession(req, res);
    res.json({ok: true});
  } catch (e) {
    next(e);
  }
});

export default router;
