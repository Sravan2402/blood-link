import { useEffect, useRef, useState } from "react";
import api from "../../services/api";
import { useToast } from "../../contexts/ToastContext";
import { navigate, useRoute } from "../../router/useRoute";
import { Alert, Button, Field } from "../../components/ui";
import { Breadcrumbs } from "../../components/kit";

// Real dual-channel OTP verification for newly registered accounts:
//   step 1 — verify the email code   (POST /auth/verify/email[/request])
//   step 2 — verify the mobile code  (POST /auth/verify/phone[/request])
// then the user signs in. When no SMTP/SMS gateway is configured the dev
// transport returns the code in the response — it is shown on screen.
export default function OTP() {
  const { notify } = useToast();
  const route = useRoute();
  const email = route.query.get("email") || "";

  const [step, setStep] = useState("phone"); // "phone" | "email" — mobile first
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [devCode, setDevCode] = useState("");
  const [emailDev, setEmailDev] = useState(""); // code from the register response
  const [busy, setBusy] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const timerRef = useRef(null);

  const startCooldown = (secs = 60) => {
    setResendIn(secs);
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setResendIn((s) => {
        if (s <= 1) {
          clearInterval(timerRef.current);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
  };

  const requestCode = async (channel) => {
    setError("");
    setBusy(true);
    try {
      const path =
        channel === "EMAIL"
          ? "/auth/verify/email/request"
          : "/auth/verify/phone/request";
      const res = await api.post(path, { email });
      setInfo(res.data.message || "");
      setDevCode(res.data.devCode || "");
      setCode("");
      startCooldown(60);
    } catch (err) {
      if (err.response?.status === 429) {
        // Registration (or a resend) already sent a code within the
        // 60 s cooldown — not an error, just wait for the timer.
        setInfo(
          "A code was already sent — check your email or the server log, or wait for the resend timer."
        );
        startCooldown(60);
      } else {
        setError(
          err.response?.data?.message || "Could not send the code. Try again."
        );
      }
    } finally {
      setBusy(false);
    }
  };

  // Flow: verify MOBILE first, then EMAIL. The register response already
  // carries the email code — stash it for step 2 and request the SMS code
  // now (SMS cooldown is independent, so this is safe right after signup).
  useEffect(() => {
    if (!email) return;
    const stored = sessionStorage.getItem("otpDevCode");
    if (stored) {
      sessionStorage.removeItem("otpDevCode");
      setEmailDev(stored);
    }
    requestCode("PHONE");
    return () => clearInterval(timerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!/^\d{6}$/.test(code)) {
      setError("Please enter the 6-digit OTP.");
      return;
    }
    setBusy(true);
    try {
      const path =
        step === "email" ? "/auth/verify/email" : "/auth/verify/phone";
      const res = await api.post(path, { email, code });
      if (step === "phone") {
        // Mobile done → email step, using the code registration sent.
        setStep("email");
        setCode("");
        setDevCode("");
        setBusy(false);
        if (emailDev) {
          setInfo(`Mobile verified ✓ — enter the email code sent to ${email}.`);
          setDevCode(emailDev);
          startCooldown(60);
        } else {
          await requestCode("EMAIL");
        }
        return;
      }
      // Both channels verified — send the user to sign in.
      setStep("done");
      notify("Mobile and email verified — sign in to continue.", "success");
      navigate("/login");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Verification failed. Check the code and try again."
      );
    } finally {
      setBusy(false);
    }
  };

  if (!email) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <Alert tone="error">
            Missing account email — start again from registration.
          </Alert>
          <div className="auth-form__row auth-form__row--center">
            <Button onClick={() => navigate("/register")}>Register</Button>
            <Button variant="ghost" onClick={() => navigate("/login")}>
              Back to login
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const isEmail = step === "email";

  return (
    <div className="auth-screen">
      <div className="auth-card">
        <Breadcrumbs
          items={[
            { label: "BloodLink", href: "#/", onClick: () => navigate("/") },
            { label: "OTP verification" },
          ]}
        />
        <div className="auth-card__brand">
          <span className="auth-card__mark">📱</span>
          <h1>{isEmail ? "Verify your email" : "Verify your mobile"}</h1>
          <p>
            {isEmail
              ? `We sent a 6-digit code to ${email}`
              : "We sent a 6-digit code to your registered mobile number"}
          </p>
        </div>

        <form onSubmit={submit} className="auth-form">
          <Alert tone="error">{error}</Alert>
          {info && <Alert tone="info">{info}</Alert>}
          {devCode && (
            <Alert tone="success">
              Dev transport — your code is: <strong>{devCode}</strong>
            </Alert>
          )}

          <Field label="Enter OTP" htmlFor="otp">
            <input
              id="otp"
              inputMode="numeric"
              maxLength={6}
              required
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              className="input otp-input"
            />
          </Field>

          <Button type="submit" className="auth-form__submit" disabled={busy}>
            {busy
              ? "Verifying…"
              : isEmail
                ? "Verify email"
                : "Verify mobile"}
          </Button>

          <div className="auth-form__row auth-form__row--center">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={resendIn > 0 || busy}
              onClick={() => requestCode(isEmail ? "EMAIL" : "PHONE")}
            >
              {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
            </Button>
          </div>

          <p className="auth-form__switch">
            <a
              href="#/login"
              onClick={(e) => {
                e.preventDefault();
                navigate("/login");
              }}
            >
              Back to login
            </a>
          </p>
        </form>
      </div>
    </div>
  );
}
