const { Router } = require('express');
const { collections } = require('../config/db');
const {
  verifyFirebaseToken,
  optionalFirebaseToken,
  requireRoles,
} = require('../middleware/auth');
const { validateDocId } = require('../middleware/validateId');
const {
  MATERIAL_READ_ROLES,
  MATERIAL_WRITE_ROLES,
} = require('../utils/constants');
const {
  listDocs,
  getDocById,
  createDoc,
  deleteDocById,
} = require('../utils/firestore');
const {
  toPublicMaterialMetadata,
  toFullMaterial,
  canDeleteMaterial,
} = require('../utils/materials');
const { isValidHttpUrl } = require('../utils/validation');

const router = Router();

/**
 * Validate `imageUrl` (required) and optional `driveLink` / `otherLink` fields.
 * Returns an error message string if invalid, or null if valid.
 */
function validateMaterialUrls(body) {
  const { imageUrl, driveLink, otherLink } = body || {};

  if (!isValidHttpUrl(imageUrl)) {
    return 'Invalid imageUrl: must be a valid http:// or https:// URL';
  }

  const optionalFields = [
    ['driveLink', driveLink],
    ['otherLink', otherLink],
  ];

  for (const [field, value] of optionalFields) {
    if (value !== undefined && value !== null && value !== '' && !isValidHttpUrl(value)) {
      return `Invalid ${field}: must be a valid http:// or https:// URL`;
    }
  }

  return null;
}

router.post(
  '/',
  verifyFirebaseToken,
  requireRoles(MATERIAL_WRITE_ROLES),
  async (req, res) => {
    const urlError = validateMaterialUrls(req.body);
    if (urlError) {
      return res.status(400).json({ message: urlError });
    }

    const payload = {
      ...req.body,
      imageUrl: req.body.imageUrl.trim(),
      createdAt: new Date(),
      tutorName:
        req.body.tutorName || req.userRecord?.name || req.user?.name || null,
      creatorEmail: req.user.email || null,
      creatorId: req.userRecord?.id || req.user?.uid || null,
    };

    if (typeof req.body.driveLink === 'string') {
      payload.driveLink = req.body.driveLink.trim();
    }
    if (typeof req.body.otherLink === 'string') {
      payload.otherLink = req.body.otherLink.trim();
    }

    const created = await createDoc(collections.materials, payload);
    return res.status(201).json(created);
  }
);

router.get('/', optionalFirebaseToken, async (req, res) => {
  const materials = await listDocs(collections.materials);
  const formatted = req.user
    ? materials.map(toFullMaterial)
    : materials.map(toPublicMaterialMetadata);

  return res.json(formatted);
});

router.get(
  '/:id',
  verifyFirebaseToken,
  requireRoles(MATERIAL_READ_ROLES),
  validateDocId('material ID'),
  async (req, res) => {
    const material = await getDocById(collections.materials, req.params.id);
    if (!material) {
      return res.status(404).json({ message: 'Material not found' });
    }

    return res.json(toFullMaterial(material));
  }
);

router.delete(
  '/:id',
  verifyFirebaseToken,
  requireRoles(MATERIAL_WRITE_ROLES),
  validateDocId('material ID'),
  async (req, res) => {
    const material = await getDocById(collections.materials, req.params.id);
    if (!material) {
      return res.status(404).json({ message: 'Material not found' });
    }

    if (!canDeleteMaterial(material, req.userRole, req.user, req.userRecord)) {
      return res.status(403).json({
        message: 'Forbidden: Only admins or the owning mentor can delete this material',
      });
    }

    await deleteDocById(collections.materials, req.params.id);
    return res.json({ message: 'Material deleted successfully' });
  }
);

module.exports = router;
