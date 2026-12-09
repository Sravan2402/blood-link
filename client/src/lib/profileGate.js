// A donor must complete these details before entering the dashboard.
// All of them are saved by the Profile page (PUT /auth/profile).
export const DONOR_REQUIRED_FIELDS = [
  "blood_group",
  "gender",
  "dob",
  "weight",
  "city",
  "latitude",
  "longitude",
];

export function donorProfileIncomplete(user) {
  if (!user || user.role !== "DONOR") return false;
  return DONOR_REQUIRED_FIELDS.some((field) => {
    const value = user[field];
    return value === undefined || value === null || value === "";
  });
}
