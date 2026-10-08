
 //Express application entrypoint.
import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import {initDb} from './db/connection.js';
import {authRequired, attachUserIfPresent} from './middleware/auth.js';
import {csrfMiddleware, csrfErrorHandler, csrfTokenRoute} from './middleware/csrf.js';
import authRoutes from './routes/auth.js';
import meRoutes from './routes/me.js';
import budgetsRoutes from './routes/budgets.js';
import transactionsRoutes from './routes/transactions.js';
import analyticsRoutes from './routes/analytics.js';
import plaidRoutes from './routes/plaid.js';
import categoriesRoutes from './routes/categories.js';
//initialize express app
const app = express();
const port = Number(process.env.PORT || 4000);
await initDb();
//middleware setup
app.use(helmet({contentSecurityPolicy: false}));
app.use(morgan('dev'));
app.use(express.json({limit: '200kb'}));
app.use(cookieParser());
let origin = process.env.FRONTEND_ORIGIN;
if (!origin) {
  origin = 'http://localhost:5173';
}
//enable CORS with credentials
app.use(cors({origin: origin, credentials: true}));
app.use(rateLimit({windowMs: 60_000, max: 120}));
//attach user if session cookie present
app.use(attachUserIfPresent);
app.use(csrfMiddleware);
//API routes
app.get('/api/health', function (req, res) {
  return res.json({ok: true});
});
app.get('/api/csrf', csrfTokenRoute);
app.use('/api/auth', authRoutes);
app.use('/api/me', authRequired, meRoutes);
app.use('/api/budgets', authRequired, budgetsRoutes);
app.use('/api/transactions', authRequired, transactionsRoutes);
app.use('/api/analytics', authRequired, analyticsRoutes);
app.use('/api/categories', authRequired, categoriesRoutes);
app.use('/api/plaid', authRequired, plaidRoutes);
//error handlers
app.use(csrfErrorHandler);
app.use(function (err, req, res, next) {
  console.error(err);
  return res.status(500).json({error: 'Internal server error'});
});
//start server
app.listen(port, function () {
  console.log('Backend listening on http://localhost:' + port);
});
