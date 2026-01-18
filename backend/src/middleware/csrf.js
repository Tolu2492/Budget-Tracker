
//CSRF protection using csrf-csrf (Double Submit Cookie Pattern).
import {doubleCsrf} from 'csrf-csrf';

function isSecureCookieEnabled() {
  return String(process.env.COOKIE_SECURE || '').toLowerCase() === 'true';
}

//bind CSRF tokens to the user's session ID when available.
function getSessionIdentifier(req) {
  //If user is logged in attachUserIfPresent sets req.sessionId.
  if (req && req.sessionId) {
    return req.sessionId;
  }
  //If not logged in yet, use bt_session cookie if present.
  if (req && req.cookies && req.cookies.bt_session) {
    return req.cookies.bt_session;
  }
  return 'anon';
}

const {
  invalidCsrfTokenError,
  generateCsrfToken,
  doubleCsrfProtection,
} = doubleCsrf({
  getSecret: function () {
    return process.env.SESSION_SECRET;
  },

  //bind token to session id
  getSessionIdentifier: getSessionIdentifier,

  cookieName: 'bt_csrf',
  cookieOptions: {
    httpOnly: true,
    sameSite: 'lax',
    secure: isSecureCookieEnabled(),
    path: '/',
  },

  //token expected in this header
  getCsrfTokenFromRequest: function (req) {
    return req.headers['x-csrf-token'];
  },
});

//all non-GET/HEAD/OPTIONS routes protected by default.
export function csrfMiddleware(req, res, next) {
  const method = String(req.method || '').toUpperCase();
  const isSafe = (method === 'GET' || method === 'HEAD' || method === 'OPTIONS');
  if (isSafe) {
    return next();
  }
  return doubleCsrfProtection(req, res, next);
}

//returns a CSRF token and sets/refreshes the CSRF cookie.
export function csrfTokenRoute(req, res) {
  const csrfToken = generateCsrfToken(req, res);
  return res.json({csrfToken: csrfToken});
}

//Converts csrf-csrf invalid token error to a clean 403.
export function csrfErrorHandler(err, req, res, next) {
  if (err === invalidCsrfTokenError) {
    return res.status(403).json({error: 'Invalid CSRF token'});
  }
  return next(err);
}
