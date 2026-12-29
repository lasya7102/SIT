const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const env = require('./config/env');
const routes = require('./routes');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { apiLimiter, authLimiter } = require('./middleware/rateLimits');
const singleValueQuery = require('./middleware/queryGuard');

const app = express();
if (env.trustProxy) app.set('trust proxy', env.trustProxy);

app.use(helmet());
// credentials:true lets the browser send the HTTP-only cookie; origin must be explicit (not *).
app.use(cors({
  origin: 'https://sit-bhls.vercel.app',
  credentials: true
}));
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

// Rate limits (see middleware/rateLimits.js). The auth routes get the stricter one on top of the general one.
app.use('/api', apiLimiter);
app.use(['/api/auth/login', '/api/auth/register', '/api/auth/change-password'], authLimiter);

app.use('/api', singleValueQuery, routes);
app.use('/api', notFound); // unknown /api paths stay JSON 404s, never the web page

// Optional: serve the built React app (npm run build in frontend/) so the whole project runs on one URL.
if (env.serveClient) {
  app.use(express.static(env.clientDist));
  app.get(/^(?!\/api(\/|$)).*/, (req, res) => res.sendFile(require('path').join(env.clientDist, 'index.html'))); // React Router paths
}
app.use(notFound);
app.use(errorHandler);

module.exports = app;
