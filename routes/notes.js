const { Router } = require('express');
const { collections } = require('../config/db');
const { verifyFirebaseToken } = require('../middleware/auth');
const { validateDocId } = require('../middleware/validateId');
const { findDocsByField, createDoc, deleteDocById } = require('../utils/firestore');

const router = Router();

router.post('/', verifyFirebaseToken, async (req, res) => {
  const { title, content } = req.body || {};
  if (!title || !content) {
    return res.status(400).json({ message: 'Missing required fields' });
  }

  const created = await createDoc(collections.notes, {
    ...req.body,
    userEmail: req.user.email,
    createdAt: new Date(),
  });
  return res.status(201).json(created);
});

router.get('/', verifyFirebaseToken, async (req, res) => {
  const notes = await findDocsByField(collections.notes, 'userEmail', req.user.email);
  res.json(notes);
});

router.delete('/:id', verifyFirebaseToken, validateDocId('note ID'), async (req, res) => {
  const deleted = await deleteDocById(collections.notes, req.params.id);
  if (!deleted) return res.status(404).json({ message: 'Note not found' });

  return res.json({ message: 'Note deleted successfully' });
});

module.exports = router;
