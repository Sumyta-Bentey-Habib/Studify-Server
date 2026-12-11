const { Router } = require('express');
const { collections } = require('../config/db');
const { verifyFirebaseToken } = require('../middleware/auth');
const { validateDocId } = require('../middleware/validateId');
const {
  findDocsByField,
  createDoc,
  updateDocById,
  deleteDocById,
} = require('../utils/firestore');

const router = Router();

router.post('/', verifyFirebaseToken, async (req, res) => {
  const { sessionId } = req.body || {};
  if (!sessionId) {
    return res.status(400).json({ message: 'Missing sessionId' });
  }

  const studentEmail = req.user.email;
  const existing = await collections.bookedSessions
    .where('sessionId', '==', sessionId)
    .where('studentEmail', '==', studentEmail)
    .limit(1)
    .get();

  if (!existing.empty) {
    return res.status(409).json({ message: 'Session already booked by this user' });
  }

  const booking = await createDoc(collections.bookedSessions, {
    ...req.body,
    studentEmail,
    paid: false,
    bookedAt: new Date(),
  });

  return res.status(201).json(booking);
});

router.get('/', verifyFirebaseToken, async (req, res) => {
  const bookings = await findDocsByField(
    collections.bookedSessions,
    'studentEmail',
    req.user.email
  );
  res.json(bookings);
});

router.patch('/:id/mark-paid', verifyFirebaseToken, validateDocId('booking ID'), async (req, res) => {
  const updated = await updateDocById(collections.bookedSessions, req.params.id, {
    paid: true,
  });
  if (!updated) return res.status(404).json({ message: 'Booking not found' });

  return res.json({ message: 'Booking marked as paid successfully' });
});

router.delete('/:id', verifyFirebaseToken, validateDocId('booking ID'), async (req, res) => {
  const deleted = await deleteDocById(collections.bookedSessions, req.params.id);
  if (!deleted) return res.status(404).json({ message: 'Booked session not found' });

  return res.json({ message: 'Booked session deleted successfully' });
});

module.exports = router;
