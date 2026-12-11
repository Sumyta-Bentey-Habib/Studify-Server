const { Router } = require('express');
const { db, collections } = require('../config/db');
const { verifyFirebaseToken } = require('../middleware/auth');
const { validateDocId } = require('../middleware/validateId');
const { USER_ROLES, UPGRADE_STATUS } = require('../utils/constants');
const {
  isValidDocId,
  listDocs,
  getDocById,
  findOneByField,
  createDoc,
  updateDocById,
} = require('../utils/firestore');

const router = Router();

// Student: submit an upgrade request
router.post('/', verifyFirebaseToken, async (req, res) => {
  const user = await findOneByField(collections.users, 'email', req.user.email);
  if (!user) return res.status(404).json({ message: 'User not found' });

  const existing = await collections.upgradeRequests
    .where('userId', '==', user.id)
    .where('status', '==', UPGRADE_STATUS.PENDING)
    .limit(1)
    .get();

  if (!existing.empty) {
    return res.status(400).json({ message: 'Upgrade request already pending' });
  }

  const newRequest = await createDoc(collections.upgradeRequests, {
    userId: user.id,
    userName: user.name || null,
    userEmail: user.email || null,
    message: req.body?.message || 'No message provided',
    status: UPGRADE_STATUS.PENDING,
    createdAt: new Date(),
  });

  return res.status(201).json({
    message: 'Upgrade request submitted',
    request: newRequest,
  });
});

// Admin: list all upgrade requests with applicant name & email
router.get('/', verifyFirebaseToken, async (req, res) => {
  const requests = await listDocs(collections.upgradeRequests);
  const userIdsToLookup = [
    ...new Set(
      requests
        .filter((item) => item.userId && (!item.userName || !item.userEmail))
        .map((item) => item.userId)
    ),
  ];

  const usersById = new Map();
  await Promise.all(
    userIdsToLookup.map(async (userId) => {
      if (!isValidDocId(userId)) return;
      const user = await getDocById(collections.users, userId);
      if (user) usersById.set(userId, user);
    })
  );

  const enriched = requests.map((item) => {
    const user = usersById.get(item.userId);
    return {
      ...item,
      userName: item.userName || user?.name || null,
      userEmail: item.userEmail || user?.email || null,
    };
  });

  res.json(enriched);
});

// Admin: approve an upgrade request
router.post('/:id/approve', verifyFirebaseToken, validateDocId('upgrade request ID'), async (req, res) => {
  const requestRef = collections.upgradeRequests.doc(req.params.id);

  const result = await db.runTransaction(async (tx) => {
    const requestSnap = await tx.get(requestRef);
    if (!requestSnap.exists) return null;

    const { userId } = requestSnap.data();
    const userRef = userId ? collections.users.doc(userId) : null;
    const userSnap = userRef ? await tx.get(userRef) : null;

    tx.update(requestRef, { status: UPGRADE_STATUS.APPROVED });
    if (userSnap && userSnap.exists) {
      tx.update(userRef, { role: USER_ROLES.MENTOR });
    }

    return true;
  });

  if (!result) return res.status(404).json({ message: 'Upgrade request not found' });
  return res.json({ message: 'Request approved & user upgraded to mentor.' });
});

// Admin: reject an upgrade request
router.post('/:id/reject', verifyFirebaseToken, validateDocId('upgrade request ID'), async (req, res) => {
  const updated = await updateDocById(collections.upgradeRequests, req.params.id, {
    status: UPGRADE_STATUS.REJECTED,
  });
  if (!updated) return res.status(404).json({ message: 'Upgrade request not found' });

  return res.json({ message: 'Request rejected.' });
});

module.exports = router;
