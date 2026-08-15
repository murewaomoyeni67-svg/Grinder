// Minimal Express server for test-mode Stripe checkout + mock mode.
// Replace the in-memory user store with your DB calls in production.

require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const app = express();
const port = process.env.PORT || 3000;

const MOCK_STRIPE = process.env.MOCK_STRIPE === 'true';
const LIFETIME_FREE_EMAILS = (process.env.LIFETIME_FREE_EMAILS || '')
  .split(',')
  .map(e => e.trim().toLowerCase())
  .filter(Boolean);

// For webhook signature verification, we need raw body.
app.use((req, res, next) => {
  if (req.originalUrl === '/api/webhook') {
    next(); // leave raw body
  } else {
    bodyParser.json()(req, res, next);
  }
});

// --------- Simple in-memory user store for demo ---------
// Replace with DB operations in real app.
const users = {}; // key: email -> { id, email, name, membership }
function findOrCreateUserByEmail(email) {
  email = email.toLowerCase();
  if (!users[email]) {
    users[email] = { id: Date.now().toString(), email, name: email.split('@')[0], membership: 'basic' };
  }
  return users[email];
}
function upgradeUserToPremium(email, note) {
  const u = findOrCreateUserByEmail(email);
  u.membership = 'premium';
  u.premiumSince = new Date().toISOString();
  u._upgradeNote = note || null;
  return u;
}

// --------- Optional Stripe initialisation ---------
let stripe = null;
if (!MOCK_STRIPE) {
  const Stripe = require('stripe');
  if (!process.env.STRIPE_SECRET_KEY) {
    console.warn('STRIPE_SECRET_KEY not set — Stripe will fail if MOCK_STRIPE is false.');
  }
  stripe = Stripe(process.env.STRIPE_SECRET_KEY);
}

// Demo auth: expects X-User-Email header. Replace with real auth/session middleware.
function demoAuth(req, res, next) {
  const email = (req.header('x-user-email') || '').toLowerCase();
  if (!email) return res.status(401).json({ error: 'Missing X-User-Email header (demo auth)' });
  req.user = findOrCreateUserByEmail(email);
  next();
}

// POST /api/upgrade
// Body: {}
app.post('/api/upgrade', demoAuth, async (req, res) => {
  const user = req.user;
  const email = user.email.toLowerCase();

  // Lifetime-free list check
  if (LIFETIME_FREE_EMAILS.includes(email)) {
    const upgraded = upgradeUserToPremium(email, 'lifetime-free email');
    return res.json({ status: 'granted', mock: false, upgraded, message: 'Lifetime free premium granted' });
  }

  // Mock mode: immediately grant premium (no Stripe involved)
  if (MOCK_STRIPE) {
    const upgraded = upgradeUserToPremium(email, 'mock-stripe-mode');
    return res.json({ status: 'granted', mock: true, upgraded, message: 'Mock upgrade — premium granted locally' });
  }

  // Real Stripe (test-mode if you set test keys)
  try {
    const priceId = process.env.STRIPE_PRICE_ID;
    if (!priceId) return res.status(500).json({ error: 'STRIPE_PRICE_ID not configured' });

    const session = await stripe.checkout.sessions.create({
      mode: 'payment', // or 'subscription' if you use a recurring price
      payment_method_types: ['card'],
      line_items: [{ price: priceId, quantity: 1 }],
      // Put the email into metadata so the webhook can identify the user
      metadata: { email },
      success_url: `${process.env.SUCCESS_URL || 'http://localhost:3000/success'}?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.CANCEL_URL || 'http://localhost:3000/cancel'}`,
    });

    return res.json({ url: session.url });
  } catch (err) {
    console.error('Stripe error', err);
    return res.status(500).json({ error: 'stripe_error', detail: err.message });
  }
});

// Stripe webhook endpoint. Must receive raw body to verify signature.
app.post('/api/webhook', bodyParser.raw({ type: 'application/json' }), (req, res) => {
  if (MOCK_STRIPE) {
    return res.status(400).send('Webhook not active in MOCK_STRIPE mode');
  }
  const sig = req.header('stripe-signature');
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!webhookSecret) {
    console.error('Missing STRIPE_WEBHOOK_SECRET');
    return res.status(500).send('Webhook not configured');
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch (err) {
    console.error('Webhook signature verification failed:', err.message);
    return res.status(400).send(`Webhook Error: ${err.message}`);
  }

  // Handle the checkout.session.completed event
  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    // Our metadata contained the user email
    const email = (session.metadata && session.metadata.email || (session.customer_details && session.customer_details.email) || '').toLowerCase();
    if (email) {
      upgradeUserToPremium(email, `stripe:session:${session.id}`);
      console.log(`Upgraded ${email} to premium via webhook`);
    } else {
      console.warn('checkout.session.completed has no email metadata');
    }
  }

  res.json({ received: true });
});

// Debug route to view in-memory user (demo)
app.get('/api/me', demoAuth, (req, res) => {
  res.json(req.user);
});

app.listen(port, () => {
  console.log(`Server running on http://localhost:${port} (MOCK_STRIPE=${MOCK_STRIPE})`);
});
