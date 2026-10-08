/*
 Cookie + server-side session authentication.
  browser stores random session id in httpOnly cookie bt_session
  server stores sessions in SQLite table sessions
  if cookie exists, look up session in DB and attach req.user
 */
import {getDb} from '../db/connection.js';
import {newId} from '../utils/id.js';

const cookieName = 'bt_session';

 //if the session cookie exists and is valid, set req.user and req.sessionId otherwise request proceeds as unauthenticated
export async function attachUserIfPresent(req, res, next) {
  try {
    let sid = null;

    //avoid optional chaining
    if (req.cookies && Object.prototype.hasOwnProperty.call(req.cookies, cookieName)) {
      sid = req.cookies[cookieName];
    }

    if (!sid) {
      return next();
    }

    const db = getDb();

    const session = await db.get(
      `SELECT s.id, s.user_id, s.expires_at, u.email
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.id = ?`,
      [sid]
    );

    if (!session) {
      return next();
    }

    //expired session = delete and clear cookie
    if (new Date(session.expires_at).getTime() <= Date.now()) {
      await db.run('DELETE FROM sessions WHERE id = ?', [sid]);
      res.clearCookie(cookieName, {path: '/'});
      return next();
    }

    req.user = {id: session.user_id, email: session.email};
    req.sessionId = session.id;
    return next();
  } catch (e) {
    return next(e);
  }
}

 //route guard that requires req.user to be set
export function authRequired(req, res, next) {
  if (!req.user) {
    return res.status(401).json({error: 'Unauthorized'});
  }
  return next();
}

 //creates a session row and sets the session cookie
export async function createSession(res, userId) {
  const db = getDb();
  const sid = newId();

  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString(); //14 days

  await db.run(
    'INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
    [sid, userId, createdAt, expiresAt]
  );

  let secure = false;
  if ((process.env.COOKIE_SECURE || '').toLowerCase() === 'true') {
    secure = true;
  }

  res.cookie(cookieName, sid, {
    httpOnly: true,
    sameSite: 'lax',
    secure: secure,
    path: '/',
    maxAge: 1000 * 60 * 60 * 24 * 14,
  });
}

 //deletes the server-side session and clears the cookie
export async function destroySession(req, res) {
  const db = getDb();

  let sid = null;
  if (req.cookies && Object.prototype.hasOwnProperty.call(req.cookies, cookieName)) {
    sid = req.cookies[cookieName];
  }

  if (sid) {
    await db.run('DELETE FROM sessions WHERE id = ?', [sid]);
  }

  res.clearCookie(cookieName, {path: '/'});
}
