import { useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import { useToast } from "../contexts/ToastContext";
import { navigate } from "../router/useRoute";
import { Alert, Button, Field } from "../components/ui";
import { ROLES, BLOOD_GROUPS, GENDERS } from "../lib/constants";

const EMPTY_FORM = {
  role: "DONOR",
  full_name: "",
  email: "",
  phone: "",
  password: "",
  hospital_name: "",
  registration_number: "",
  // Donor details — mandatory for the DONOR role (profile gate).
  blood_group: "",
  gender: "",
  dob: "",
  weight: "",
  city: "",
  latitude: "",
  longitude: "",
};

export default function Register() {
  const { register } = useAuth();
  const { notify } = useToast();
  const [form, setForm] = useState(EMPTY_FORM);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const update = (key) => (e) =>
    setForm((prev) => ({ ...prev, [key]: e.target.value }));

  const isHospital = form.role === "HOSPITAL";
  const isDonor = form.role === "DONOR";

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setError("Geolocation is not supported by this browser.");
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setForm((prev) => ({
          ...prev,
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
        }));
        setError("");
      },
      () => setError("Could not get your location — enter latitude and longitude manually.")
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const payload = { ...form };
      if (!isHospital) {
        delete payload.hospital_name;
        delete payload.registration_number;
      }
      if (!isDonor) {
        delete payload.blood_group;
        delete payload.gender;
        delete payload.dob;
        delete payload.weight;
        delete payload.city;
        delete payload.latitude;
        delete payload.longitude;
      }
      const user = await register(payload);
      if (user.needsVerification) {
        // Registration already sent the email OTP (60s resend cooldown) —
        // hand its dev-transport code to the OTP screen via sessionStorage.
        if (user.devCode) sessionStorage.setItem("otpDevCode", user.devCode);
        notify("Verify your email and mobile number to continue.", "info");
        navigate(`/otp?email=${encodeURIComponent(user.email)}`);
        return;
      }
      notify(`Account created. Welcome, ${user.full_name}!`, "success");
      navigate("/dashboard");
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        "Unable to create account. Please try again.";
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <div className="auth-card__brand">
          <span className="auth-card__mark">🩸</span>
          <h1>Join BloodLink</h1>
          <p>Register to donate blood or request blood for your hospital</p>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <Alert tone="error">{error}</Alert>

          <Field label="I am a" htmlFor="role">
            <select
              id="role"
              value={form.role}
              onChange={update("role")}
              className="input"
            >
              {ROLES.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Full name" htmlFor="full_name">
            <input
              id="full_name"
              required
              placeholder="John Doe"
              value={form.full_name}
              onChange={update("full_name")}
              className="input"
            />
          </Field>

          <Field label="Email" htmlFor="email">
            <input
              id="email"
              type="email"
              required
              placeholder="you@example.com"
              value={form.email}
              onChange={update("email")}
              className="input"
            />
          </Field>

          <Field label="Phone" htmlFor="phone">
            <input
              id="phone"
              type="tel"
              required
              placeholder="+91 98765 43210"
              value={form.phone}
              onChange={update("phone")}
              className="input"
            />
          </Field>

          <Field
            label="Password"
            htmlFor="password"
            hint="At least 6 characters"
          >
            <input
              id="password"
              type="password"
              required
              minLength={6}
              placeholder="••••••••"
              value={form.password}
              onChange={update("password")}
              className="input"
            />
          </Field>

          {isDonor && (
            <>
              <Field label="Blood group" htmlFor="blood_group">
                <select
                  id="blood_group"
                  required
                  value={form.blood_group}
                  onChange={update("blood_group")}
                  className="input"
                >
                  <option value="">Select…</option>
                  {BLOOD_GROUPS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </Field>
              <Field label="Gender" htmlFor="gender">
                <select
                  id="gender"
                  required
                  value={form.gender}
                  onChange={update("gender")}
                  className="input"
                >
                  <option value="">Select…</option>
                  {GENDERS.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                </select>
              </Field>
              <Field label="Date of birth" htmlFor="dob">
                <input
                  id="dob"
                  type="date"
                  required
                  value={form.dob}
                  onChange={update("dob")}
                  className="input"
                />
              </Field>
              <Field label="Weight (kg)" htmlFor="weight">
                <input
                  id="weight"
                  type="number"
                  min="0"
                  required
                  placeholder="60"
                  value={form.weight}
                  onChange={update("weight")}
                  className="input"
                />
              </Field>
              <Field label="City" htmlFor="city">
                <input
                  id="city"
                  required
                  placeholder="Hyderabad"
                  value={form.city}
                  onChange={update("city")}
                  className="input"
                />
              </Field>
              <Field
                label="Location"
                hint="Required to find donors near hospitals"
              >
                <div className="location-row">
                  <input
                    aria-label="Latitude"
                    type="number"
                    step="any"
                    required
                    placeholder="Latitude"
                    value={form.latitude}
                    onChange={update("latitude")}
                    className="input"
                  />
                  <input
                    aria-label="Longitude"
                    type="number"
                    step="any"
                    required
                    placeholder="Longitude"
                    value={form.longitude}
                    onChange={update("longitude")}
                    className="input"
                  />
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={useMyLocation}
                >
                  Use my current location
                </Button>
              </Field>
            </>
          )}

          {isHospital && (
            <>
              <Field label="Hospital name" htmlFor="hospital_name">
                <input
                  id="hospital_name"
                  required
                  placeholder="City Care Hospital"
                  value={form.hospital_name}
                  onChange={update("hospital_name")}
                  className="input"
                />
              </Field>
              <Field
                label="Registration number"
                htmlFor="registration_number"
              >
                <input
                  id="registration_number"
                  required
                  placeholder="REG-0001"
                  value={form.registration_number}
                  onChange={update("registration_number")}
                  className="input"
                />
              </Field>
            </>
          )}

          <Button type="submit" className="auth-form__submit" disabled={submitting}>
            {submitting ? "Creating account…" : "Create Account"}
          </Button>

          <p className="auth-form__switch">
            Already have an account?{" "}
            <a
              href="#/login"
              onClick={(e) => {
                e.preventDefault();
                navigate("/login");
              }}
            >
              Sign in
            </a>
          </p>
        </form>
      </div>
    </div>
  );
}
