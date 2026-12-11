const { Router } = require('express');
const { collections } = require('../config/db');
const { verifyFirebaseToken } = require('../middleware/auth');
const { validateDocId } = require('../middleware/validateId');
const {
  listDocs,
  getDocById,
  createDoc,
  deleteDocById,
} = require('../utils/firestore');

const router = Router();

router.post('/', verifyFirebaseToken, async (req, res) => {
  const created = await createDoc(collections.sessions, req.body);
  res.status(201).json(created);
});

router.get('/', async (req, res) => {
  const sessions = await listDocs(collections.sessions);
  res.json(sessions);
});

router.get('/:id', validateDocId('session ID'), async (req, res) => {
  const session = await getDocById(collections.sessions, req.params.id);
  if (!session) return res.status(404).json({ message: 'Session not found' });

  return res.json(session);
});

router.delete('/:id', verifyFirebaseToken, validateDocId('session ID'), async (req, res) => {
  const deleted = await deleteDocById(collections.sessions, req.params.id);
  if (!deleted) return res.status(404).json({ message: 'Session not found' });

  return res.json({ message: 'Session deleted successfully' });
});

module.exports = router;
