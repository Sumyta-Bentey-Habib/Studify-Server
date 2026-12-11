const { Router } = require('express');
const { collections } = require('../config/db');
const { verifyFirebaseToken } = require('../middleware/auth');
const { findDocsByField, createDoc } = require('../utils/firestore');

const router = Router();

router.post('/', verifyFirebaseToken, async (req, res) => {
  const created = await createDoc(collections.studentMaterials, {
    ...req.body,
    userEmail: req.user.email,
    createdAt: new Date(),
  });
  res.status(201).json(created);
});

router.get('/', verifyFirebaseToken, async (req, res) => {
  const materials = await findDocsByField(
    collections.studentMaterials,
    'userEmail',
    req.user.email
  );
  res.json(materials);
});

module.exports = router;
