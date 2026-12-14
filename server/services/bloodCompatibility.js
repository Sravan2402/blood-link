/**
 * Blood-group compatibility for cross-group donor matching.
 *
 * A donor can serve a request when donation is possible:
 *   O-  donates to every group;  O+  to O+/A+/B+/AB+;
 *   A-  to A-/A+/AB-/AB+;       A+  to A+/AB+;
 *   B-  to B-/B+/AB-/AB+;       B+  to B+/AB+;
 *   AB- to AB-/AB+;             AB+  to AB+ only.
 *
 * Exact matches are ranked ahead of compatible-only donors; within each
 * tier the published PriorityScore (eq. 2) and then distance decide.
 */
const COMPATIBLE_WITH = {
  "O-": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
  "O+": ["O+", "A+", "B+", "AB+"],
  "A-": ["A-", "A+", "AB-", "AB+"],
  "A+": ["A+", "AB+"],
  "B-": ["B-", "B+", "AB-", "AB+"],
  "B+": ["B+", "AB+"],
  "AB-": ["AB-", "AB+"],
  "AB+": ["AB+"],
};

/** Blood groups whose donation can serve a request for `requestedGroup`. */
function compatibleGroups(requestedGroup) {
  return COMPATIBLE_WITH[requestedGroup] || [requestedGroup];
}

/**
 * Sort comparator for donor candidates of a request:
 * exact group first, then PriorityScore (eq. 2) descending,
 * then distance ascending.
 */
function byDonorPriority(requestedGroup) {
  return (a, b) => {
    const exactA = a.blood_group === requestedGroup ? 0 : 1;
    const exactB = b.blood_group === requestedGroup ? 0 : 1;
    if (exactA !== exactB) return exactA - exactB;
    if (b.priority_score !== a.priority_score) {
      return b.priority_score - a.priority_score;
    }
    return (a.distance_km || 0) - (b.distance_km || 0);
  };
}

module.exports = { compatibleGroups, byDonorPriority };
