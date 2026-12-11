const { Router } = require('express');
const Stripe = require('stripe');
const { collections } = require('../config/db');
const { verifyFirebaseToken } = require('../middleware/auth');
const { isValidDocId, updateDocById } = require('../utils/firestore');

const router = Router();

let stripeClient;
function getStripeClient() {
  if (!stripeClient) {
    if (!process.env.STRIPE_SECRET_KEY) {
      throw new Error('Missing STRIPE_SECRET_KEY environment variable');
    }
    stripeClient = new Stripe(process.env.STRIPE_SECRET_KEY);
  }
  return stripeClient;
}

function getClientUrl() {
  const raw = (process.env.CLIENT_URL || '').trim().replace(/\/+$/, '');
  if (!raw) {
    throw new Error('Missing CLIENT_URL environment variable');
  }
  return raw;
}

// Create a Stripe checkout session
router.post('/create-checkout-session', verifyFirebaseToken, async (req, res) => {
  const { title, amount, bookedSessionId } = req.body || {};

  if (!title || !amount || !bookedSessionId) {
    return res.status(400).json({ error: 'Missing title, amount or bookedSessionId' });
  }

  const clientUrl = getClientUrl();
  const stripe = getStripeClient();
  const session = await stripe.checkout.sessions.create({
    payment_method_types: ['card'],
    mode: 'payment',
    line_items: [
      {
        price_data: {
          currency: 'usd',
          product_data: { name: title },
          unit_amount: amount,
        },
        quantity: 1,
      },
    ],
    success_url: `${clientUrl}/payment-success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${clientUrl}/cancel`,
    client_reference_id: bookedSessionId,
  });

  return res.json({ url: session.url });
});

// Verify a Stripe payment session and mark booking as paid
router.get('/verify-payment-session', verifyFirebaseToken, async (req, res) => {
  const { sessionId } = req.query;
  if (!sessionId) return res.status(400).json({ paid: false });

  const stripe = getStripeClient();
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  if (
    session.payment_status === 'paid' &&
    isValidDocId(session.client_reference_id)
  ) {
    await updateDocById(collections.bookedSessions, session.client_reference_id, {
      paid: true,
    });
    return res.json({ paid: true });
  }

  return res.json({ paid: false });
});

module.exports = router;
