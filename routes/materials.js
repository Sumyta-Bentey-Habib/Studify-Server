const { Router } = require('express');
const { collections } = require('../config/db');
const { verifyFirebaseToken } = require('../middleware/auth');
const { validateDocId } = require('../middleware/validateId');
const { listDocs, createDoc, deleteDocById } = require('../utils/firestore');

const router = Router();

router.post('/', verifyFirebaseToken, async (req, res) => {
  const created = await createDoc(collections.materials, req.body);
  res.status(201).json(created);
});

router.get('/', async (req, res) => {
  const materials = await listDocs(collections.materials);
  res.json(materials);
});

router.delete('/:id', verifyFirebaseToken, validateDocId('material ID'), async (req, res) => {
  const deleted = await deleteDocById(collections.materials, req.params.id);
  if (!deleted) return res.status(404).json({ message: 'Material not found' });

  return res.json({ message: 'Material deleted successfully' });
});

module.exports = router;
