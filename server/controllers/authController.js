const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const pool = require("../config/db");
const redis = require("../services/redisService");
const dotenv = require("dotenv");
const { issueOtp } = require("../services/otpService");
const { audit } = require("../services/auditService");
const { findHospitalMatch } = require("../services/registryService");
dotenv.config();

const VALID_ROLES = ["DONOR", "HOSPITAL", "ADMIN", "BLOOD_BANK", "CAMP_ORGANIZER"];

const register = async (req, res) => {
  const client = await pool.connect();

  try {
    const {
      full_name,
      email,
      phone,
      password,
      role,
      hospital_name,
      registration_number,
      bank_name,
      license_number,
      organization_name,
      blood_group,
      gender,
      dob,
      weight,
      city,
      latitude,
      longitude,
    } = req.body;

    if (!full_name || !email || !phone || !password || !role) {
      return res.status(400).json({
        success: false,
        message: "All fields are required",
      });
    }

    const userRole = role.toUpperCase();
    if (!VALID_ROLES.includes(userRole)) {
      return res.status(400).json({
        success: false,
        message: "Invalid role",
      });
    }

    const existingUser = await client.query(
      "SELECT 1 FROM users WHERE email = $1",
      [email],
    );

    if (existingUser.rowCount > 0) {
      return res.status(409).json({
        success: false,
        message: "Email already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await client.query("BEGIN");

    const newUser = await client.query(
      `INSERT INTO users
      (full_name, email, phone, password_hash, role, is_verified, email_verified, phone_verified, verification_started_at)
      VALUES ($1,$2,$3,$4,$5, FALSE, FALSE, FALSE, NOW())
      RETURNING *`,
      [full_name, email, phone, hashedPassword, userRole],
    );

    const userId = newUser.rows[0].user_id;

    if (userRole === "DONOR") {
      // Donor details are collected on the registration form; the profile
      // gate treats them as required, so save whatever was provided here.
      await client.query(
        `INSERT INTO donors
           (user_id, blood_group, gender, dob, weight, city, latitude, longitude)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          userId,
          blood_group || null,
          gender || null,
          dob || null,
          weight != null && weight !== "" ? Number(weight) : null,
          city || null,
          latitude != null && latitude !== "" ? Number(latitude) : null,
          longitude != null && longitude !== "" ? Number(longitude) : null,
        ],
      );
    }
    if (userRole === "HOSPITAL") {
      if (!hospital_name || !registration_number) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          success: false,
          message: "Hospital name and registration number are required",
        });
      }
      await client.query(
        `INSERT INTO hospitals
     (user_id, hospital_name, registration_number)
     VALUES ($1, $2, $3)`,
        [userId, hospital_name, registration_number],
      );
    }
    if (userRole === "BLOOD_BANK") {
      if (!bank_name || !license_number) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          success: false,
          message: "Bank name and license number are required",
        });
      }
      await client.query(
        `INSERT INTO blood_banks (user_id, bank_name, license_number)
         VALUES ($1, $2, $3)`,
        [userId, bank_name, license_number],
      );
    }
    if (userRole === "CAMP_ORGANIZER") {
      if (!organization_name) {
        await client.query("ROLLBACK");
        return res.status(400).json({
          success: false,
          message: "Organization name is required",
        });
      }
      await client.query(
        `INSERT INTO camp_organizers (user_id, organization_name)
         VALUES ($1, $2)`,
        [userId, organization_name],
      );
    }
    if (userRole === "ADMIN") {
      await client.query("INSERT INTO admins (user_id) VALUES ($1)", [userId]);
    }

    await client.query("COMMIT");

    // Tier-1 registry check: if the hospital appears in the imported PMJAY
    // empanelled-hospital list (unique name or empanelment-id match), verify
    // it immediately. Anything else stays unverified for admin review.
    if (userRole === "HOSPITAL") {
      try {
        const match = await findHospitalMatch(hospital_name, registration_number);
        if (match) {
          await pool.query(
            `UPDATE hospitals
                SET verified = TRUE,
                    verified_via = 'PMJAY_MATCH',
                    license_number = COALESCE($1, license_number)
              WHERE user_id = $2`,
            [match.empanelment_id || null, userId],
          );
        }
      } catch (regErr) {
        console.error("PMJAY registry check skipped:", regErr.message);
      }
    }

    const { password_hash, ...userData } = newUser.rows[0];

    // Kick off email verification immediately (OTP). Phone OTP follows in
    // the verification screen. Dev transport returns the code for testing.
    let emailOtp = null;
    try {
      emailOtp = await issueOtp({ userId, channel: "EMAIL", target: email });
    } catch (otpErr) {
      console.error("Register OTP error:", otpErr.message);
    }

    await audit({ actorId: userId, actorRole: userRole, action: "REGISTER", entityType: "USER", entityId: userId, ip: req.ip });

    return res.status(201).json({
      success: true,
      message: "User registered successfully",
      user: userData,
      verification: {
        required: true,
        email_sent: true,
        email_delivery: emailOtp?.transport || "dev-log",
        devCode: emailOtp?.devCode,
        expires_in_minutes: 5,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error(error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  } finally {
    client.release();
  }
};

const login = async (req, res) => {
  try {
    const { email, password, role } = req.body;

    // Check required fields
    if (!email || !password || !role) {
      return res.status(400).json({
        success: false,
        message: "Email, password, and role are required",
      });
    }

    const userRole = role.toUpperCase();

    // Find user by email and role
    const result = await pool.query(
      "SELECT * FROM users WHERE email = $1 AND role = $2",
      [email, userRole],
    );

    // User not found
    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or role",
      });
    }

    const user = result.rows[0];

    if (user.status === "SUSPENDED") {
      return res.status(403).json({
        success: false,
        message: "This account has been suspended. Contact an administrator.",
      });
    }

    // Compare password
    const isPasswordValid = await bcrypt.compare(password, user.password_hash);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid password",
      });
    }

    // Registration must be completed before sign-in: an account whose
    // email OTP was never entered is rejected here, with the code the
    // client already understands (VERIFICATION_REQUIRED) so it opens
    // the OTP screen instead of the dashboard.
    if (!user.email_verified) {
      return res.status(403).json({
        success: false,
        code: "VERIFICATION_REQUIRED",
        message: "Email not verified. Enter the OTP sent during registration.",
        email,
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      {
        user_id: user.user_id,
        role: user.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: "4h",
      },
    );

    // best-effort last-login bookkeeping (admin user list shows it)
    pool
      .query("UPDATE users SET last_login_at = NOW() WHERE user_id = $1", [user.user_id])
      .catch(() => {});

    // Remove password before sending response
    const { password_hash, ...userData } = user;
    const safeUser = await attachDonorProfile(userData);

    return res.status(200).json({
      success: true,
      message: "Login successful",
      token,
      user: safeUser,
    });
  } catch (error) {
    console.error("Login Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal Server Error",
    });
  }
};

// Donor details live in the donors table. Merge them into the user object so
// the client can (a) enforce the donor profile gate and (b) prefill the form.
const DONOR_PROFILE_SQL = `
  SELECT blood_group, gender,
         to_char(dob, 'YYYY-MM-DD') AS dob,
         weight, city, latitude, longitude,
         to_char(last_donation_date, 'YYYY-MM-DD') AS last_donation_date,
         alcohol_consumed_recently, available_for_requests, eligibility_status
  FROM donors WHERE user_id = $1`;

async function attachDonorProfile(user) {
  if (!user || user.role !== "DONOR") return user;
  try {
    const d = await pool.query(DONOR_PROFILE_SQL, [user.user_id]);
    if (d.rows[0]) return { ...user, ...d.rows[0] };
  } catch (err) {
    console.error("Attach Donor Profile Error:", err.message);
  }
  return user;
}

const getProfile = async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT user_id, full_name, email, phone, role,
              profile_image, is_verified, email_verified, phone_verified, preferences, status
       FROM users
       WHERE user_id = $1`,
      [req.user.user_id],
    );

    if (result.rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const user = await attachDonorProfile(result.rows[0]);

    return res.status(200).json({
      success: true,
      user,
    });
  } catch (error) {
    console.error("Get Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

const updateProfile = async (req, res) => {
  const client = await pool.connect();

  try {
    const { full_name, phone, profile_image } = req.body;
    const userId = req.user.user_id;
    const role = req.user.role;

    await client.query("BEGIN");

    // Update users table
    const userResult = await client.query(
      `UPDATE users
       SET full_name = COALESCE($1, full_name),
           phone = COALESCE($2, phone),
           profile_image = COALESCE($3, profile_image),
           updated_at = NOW()
       WHERE user_id = $4
       RETURNING *`,
      [full_name, phone, profile_image, userId],
    );

    if (userResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Update donor details (these are the fields the donor profile gate requires)
    if (role === "DONOR") {
      const {
        blood_group,
        gender,
        dob,
        weight,
        city,
        last_donation_date,
        latitude,
        longitude,
        alcohol_consumed_recently,
      } = req.body;

      await client.query(
        `UPDATE donors
         SET blood_group = COALESCE($1, blood_group),
             gender = COALESCE($2, gender),
             dob = COALESCE($3, dob),
             weight = COALESCE($4, weight),
             city = COALESCE($5, city),
             last_donation_date = COALESCE($6, last_donation_date),
             latitude = COALESCE($7, latitude),
             longitude = COALESCE($8, longitude),
             alcohol_consumed_recently = COALESCE($9, alcohol_consumed_recently)
         WHERE user_id = $10`,
        [
          blood_group,
          gender,
          dob,
          weight,
          city,
          last_donation_date,
          latitude,
          longitude,
          alcohol_consumed_recently,
          userId,
        ],
      );
    }

    // Update hospital details
    else if (role === "HOSPITAL") {
      const {
        hospital_name,
        registration_number,
        contact_person,
        email,
        address,
        city,
        state,
        pincode,
        latitude,
        longitude,
      } = req.body;

      const hospitalResult = await client.query(
        `UPDATE hospitals
     SET hospital_name = COALESCE($1, hospital_name),
         registration_number = COALESCE($2, registration_number),
         contact_person = COALESCE($3, contact_person),
         email = COALESCE($4, email),
         address = COALESCE($5, address),
         city = COALESCE($6, city),
         state = COALESCE($7, state),
         pincode = COALESCE($8, pincode),
         latitude = COALESCE($9, latitude),
         longitude = COALESCE($10, longitude)
     WHERE user_id = $11`,
        [
          hospital_name,
          registration_number,
          contact_person,
          email,
          address,
          city,
          state,
          pincode,
          latitude,
          longitude,
          userId,
        ],
      );

      if (hospitalResult.rowCount === 0) {
        await client.query("ROLLBACK");

        return res.status(404).json({
          success: false,
          message: "Hospital profile not found",
        });
      }
    }
    // BLOOD_BANK
    else if (role === "BLOOD_BANK") {
      const { bank_name, license_number, contact_person, email, address, city, state, pincode, latitude, longitude } = req.body;
      await client.query(
        `UPDATE blood_banks
         SET bank_name = COALESCE($1, bank_name),
             license_number = COALESCE($2, license_number),
             contact_person = COALESCE($3, contact_person),
             email = COALESCE($4, email),
             address = COALESCE($5, address),
             city = COALESCE($6, city),
             state = COALESCE($7, state),
             pincode = COALESCE($8, pincode),
             latitude = COALESCE($9, latitude),
             longitude = COALESCE($10, longitude)
         WHERE user_id = $11`,
        [bank_name, license_number, contact_person, email, address, city, state, pincode, latitude, longitude, userId],
      );
    }
    // CAMP_ORGANIZER
    else if (role === "CAMP_ORGANIZER") {
      const { organization_name, contact_person, city } = req.body;
      await client.query(
        `UPDATE camp_organizers
         SET organization_name = COALESCE($1, organization_name),
             contact_person = COALESCE($2, contact_person),
             city = COALESCE($3, city)
         WHERE user_id = $4`,
        [organization_name, contact_person, city, userId],
      );
    }
    // ADMIN
    else if (role === "ADMIN") {
      // Add admin-specific update here if needed
    }

    await client.query("COMMIT");

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
    });
  } catch (error) {
    await client.query("ROLLBACK");

    console.error("Update Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  } finally {
    client.release();
  }
};

const deleteProfile = async (req, res) => {
  const client = await pool.connect();
  try {
    const userId = req.user.user_id;
    await client.query("BEGIN");
    const result = await client.query(
      "DELETE FROM users WHERE user_id = $1 RETURNING user_id, email",
      [userId],
    );
    if (result.rowCount === 0) {
      await client.query("ROLLBACK");
      return res.status(404).json({ success: false, message: "User not found" });
    }
    await client.query("COMMIT");
    await audit({ actorId: userId, actorRole: req.user.role, action: "ACCOUNT_DELETED", entityType: "USER", entityId: userId, ip: req.ip });
    return res.status(200).json({
      success: true,
      message: "Account and all linked records deleted",
    });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("Delete Profile Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  } finally {
    client.release();
  }
};

const changePassword = async (req, res) => {
  try {
    const { current_password, new_password } = req.body;
    if (!current_password || !new_password) {
      return res.status(400).json({ success: false, message: "Current and new password are required" });
    }
    if (String(new_password).length < 8) {
      return res.status(400).json({ success: false, message: "New password must be at least 8 characters" });
    }
    const result = await pool.query("SELECT password_hash FROM users WHERE user_id=$1", [req.user.user_id]);
    if (result.rowCount === 0) {
      return res.status(404).json({ success: false, message: "User not found" });
    }
    const ok = await bcrypt.compare(current_password, result.rows[0].password_hash);
    if (!ok) {
      return res.status(401).json({ success: false, message: "Current password is incorrect" });
    }
    const hashed = await bcrypt.hash(new_password, 10);

    // password changed → every existing token for this user is revoked now
    await redis.denyUser(req.user.user_id);
    await pool.query("UPDATE users SET password_hash=$1, updated_at=NOW() WHERE user_id=$2", [hashed, req.user.user_id]);
    await audit({ actorId: req.user.user_id, actorRole: req.user.role, action: "PASSWORD_CHANGED", entityType: "USER", entityId: req.user.user_id, ip: req.ip });
    return res.status(200).json({ success: true, message: "Password updated successfully" });
  } catch (error) {
    console.error("Change Password Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

const updatePreferences = async (req, res) => {
  try {
    const prefs = req.body;
    if (!prefs || typeof prefs !== "object" || Array.isArray(prefs)) {
      return res.status(400).json({ success: false, message: "preferences object required" });
    }
    const result = await pool.query(
      `UPDATE users
       SET preferences = preferences || $1::jsonb, updated_at = NOW()
       WHERE user_id = $2
       RETURNING preferences`,
      [JSON.stringify(prefs), req.user.user_id],
    );
    return res.status(200).json({
      success: true,
      message: "Preferences saved",
      preferences: result.rows[0].preferences,
    });
  } catch (error) {
    console.error("Preferences Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

const getPreferences = async (req, res) => {
  try {
    const result = await pool.query("SELECT preferences FROM users WHERE user_id=$1", [req.user.user_id]);
    return res.status(200).json({ success: true, preferences: result.rows[0]?.preferences || {} });
  } catch (error) {
    console.error("Preferences Error:", error);
    return res.status(500).json({ success: false, message: "Internal server error" });
  }
};

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  deleteProfile,
  changePassword,
  updatePreferences,
  getPreferences,
};
