const { USER_ROLES } = require('./constants');

const PUBLIC_OPTIONAL_FIELDS = ['title', 'description', 'tutorName', 'sessionId', 'createdAt'];

/**
 * Strip private resource URLs (`driveLink`, `otherLink`, signed download URLs)
 * and return public catalog metadata only.
 * @param {object} material
 * @returns {object}
 */
function toPublicMaterialMetadata(material) {
  const metadata = {
    id: material.id,
    _id: material._id || material.id,
    subjectName: material.subjectName ?? null,
    imageUrl: material.imageUrl ?? null,
    hasDriveResource: Boolean(material.driveLink),
    hasExternalResource: Boolean(material.otherLink),
  };

  for (const field of PUBLIC_OPTIONAL_FIELDS) {
    if (material[field] !== undefined) {
      metadata[field] = material[field];
    }
  }

  return metadata;
}

/**
 * Return the full authorized material payload for authenticated viewers.
 * @param {object} material
 * @returns {object}
 */
function toFullMaterial(material) {
  return {
    ...material,
    id: material.id,
    _id: material._id || material.id,
    hasDriveResource: Boolean(material.driveLink),
    hasExternalResource: Boolean(material.otherLink),
  };
}

/**
 * Check whether the authenticated user is permitted to delete a material.
 * Admins may delete any material; tutors/mentors may delete only their own.
 * @param {object} material
 * @param {string | null} userRole
 * @param {object} userClaims
 * @param {object | null} userRecord
 * @returns {boolean}
 */
function canDeleteMaterial(material, userRole, userClaims, userRecord) {
  if (userRole === USER_ROLES.ADMIN) return true;
  if (userRole !== USER_ROLES.MENTOR && userRole !== USER_ROLES.TUTOR) {
    return false;
  }

  const ownerEmail =
    material.creatorEmail || material.tutorEmail || material.mentorEmail || material.userEmail;
  if (ownerEmail && userClaims?.email) {
    return ownerEmail === userClaims.email;
  }

  const ownerId = material.creatorId || material.userId;
  if (ownerId) {
    return ownerId === userRecord?.id || ownerId === userClaims?.uid;
  }

  return false;
}

module.exports = {
  toPublicMaterialMetadata,
  toFullMaterial,
  canDeleteMaterial,
};
