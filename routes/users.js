const { Router } = require('express');
const { collections } = require('../config/db');
const { verifyFirebaseToken } = require('../middleware/auth');
const { validateDocId } = require('../middleware/validateId');
const { USER_ROLES } = require('../utils/constants');
const {
  listDocs,
  findOneByField,
  createDoc,
  updateDocById,
  deleteDocById,
} = require('../utils/firestore');

const router = Router();

router.post('/', verifyFirebaseToken, async (req, res) => {
  const { name, email } = req.body || {};
  if (!name || !email) {
    return res.status(400).json({ message: 'Missing name or email' });
  }

  const existing = await findOneByField(collections.users, 'email', email);
  if (existing) {
    return res.status(409).json({ message: 'User already exists' });
  }

  const created = await createDoc(collections.users, {
    ...req.body,
    role: USER_ROLES.STUDENT, // always default to student on creation
    createdAt: new Date(),
  });

  return res.status(201).json(created);
});

router.get('/', verifyFirebaseToken, async (req, res) => {
  const users = await listDocs(collections.users);
  res.json(users);
});

router.get('/:email', verifyFirebaseToken, async (req, res) => {
  const user = await findOneByField(collections.users, 'email', req.params.email);
  if (!user) return res.status(404).json({ message: 'User not found' });

  return res.json(user);
});

router.patch('/:id/role', verifyFirebaseToken, validateDocId('user ID'), async (req, res) => {
  const { role } = req.body || {};
  if (!role) return res.status(400).json({ message: 'Missing role' });

  const updated = await updateDocById(collections.users, req.params.id, { role });
  if (!updated) return res.status(404).json({ message: 'User not found' });

  return res.json({ message: 'Role updated successfully' });
});

router.delete('/:id', verifyFirebaseToken, validateDocId('user ID'), async (req, res) => {
  const deleted = await deleteDocById(collections.users, req.params.id);
  if (!deleted) return res.status(404).json({ message: 'User not found' });

  return res.json({ message: 'User deleted successfully' });
});

module.exports = router;
