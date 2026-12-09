"use client";
import { useState, useEffect, Suspense } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Eye,
  EyeOff,
  GraduationCap,
  Users,
  ShieldCheck,
  RotateCcw,
  MailCheck,
} from "lucide-react";
import {
  Logo,
  EducationArt,
  Field,
  ErrorBox,
  Badge,
} from "@/components/shared";
import { Button } from "@/components/ui/button";
import { post } from "@/lib/api";
function AuthContent() {
  const params = useParams();
  const router = useRouter();
  const search = useSearchParams();
  const mode = (params.path as string[])?.[0] || "sign-in";
  const role = search.get("role");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<any>(null);
  const [code, setCode] = useState("");
  const [reset, setReset] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    setError("");
    setMessage("");
    if (mode === "verify" || mode === "invitation") {
      const saved = sessionStorage.getItem("tc_verification");
      if (saved) {
        const value = JSON.parse(saved);
        setChallenge(value.challenge);
        setEmail(value.email);
        setReset(value.reset);
      }
      if (mode === "invitation" && search.get("challenge")) {
        setChallenge({ challenge_id: search.get("challenge") });
        setEmail(search.get("email") || "");
        setReset(true);
      }
    }
  }, [mode, search]);
  const verifyMode = mode === "verify" || mode === "invitation";
  const register = mode === "register";
  const recover = mode === "forgot-password";
  const title = verifyMode
    ? challenge?.mfa_setup_id
      ? "Secure your staff account"
      : "Verify your account"
    : recover
      ? "Forgot password?"
      : register
        ? role
          ? `${role === "tutor" ? "Tutor" : "Parent"} registration`
          : "A better connection starts here."
        : "Welcome back.";
  const story = register
    ? "Qualified home tutors. Meaningful connections."
    : recover
      ? "Let’s get you back to learning."
      : verifyMode
        ? "A little security. A lot of confidence."
        : "Good teaching changes everything.";
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const form = new FormData(e.currentTarget);
    try {
      let result: any;
      if (verifyMode) {
        if (!challenge)
          throw new Error(
            "Start with sign-in or registration to request a code.",
          );
        result = await post(
          challenge.mfa_setup_id ? "/auth/mfa/confirm" : "/auth/verify",
          {
            challenge_id: challenge.mfa_setup_id || challenge.challenge_id,
            code,
            ...(reset ? { password } : {}),
          },
        );
      } else if (recover) {
        result = await post("/auth/recover", { email });
        setReset(true);
      } else if (register) {
        if (password !== form.get("confirm"))
          throw new Error("Passwords do not match");
        result = await post("/auth/register", {
          name: form.get("name"),
          email,
          phone: String(form.get("phone")).startsWith("+92")
            ? form.get("phone")
            : "+92" + String(form.get("phone")).replace(/^0/, ""),
          city: form.get("city"),
          password,
          role,
          terms: form.get("terms") === "on",
          messaging: form.get("messaging") === "on",
        });
      } else {
        result = await post("/auth/login", {
          email,
          password,
          otp: form.get("otp") || "",
        });
      }
      if (result.user) {
        sessionStorage.removeItem("tc_verification");
        router.push(
          result.user.role === "tutor" && result.user.approval === "pending"
            ? "/portal/profile"
            : "/portal",
        );
      } else if (result.login_required) {
        setChallenge(null);
        router.push("/auth/sign-in");
        setMessage(result.message);
      } else if (result.challenge_id || result.mfa_setup_id) {
        sessionStorage.setItem(
          "tc_verification",
          JSON.stringify({ challenge: result, email, reset: recover || reset }),
        );
        setChallenge(result);
        setCode("");
        router.push("/auth/verify");
      } else setMessage(result.message || "Please check your email.");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="auth-layout">
      <aside className="auth-story">
        <Logo dark />
        <div className="auth-story-main">
          <EducationArt />
          <h2>{story}</h2>
          <p>
            {register
              ? "Find the right fit in Lahore and Islamabad, with reviewed credentials, a two-day demo and a team that’s here to help."
              : "A trusted connection between families, dedicated tutors and the people who bring them together."}
          </p>
        </div>
        <footer>Connecting talent with opportunity.</footer>
      </aside>
      <main id="main" className="auth-pane">
        <div className="auth-top">
          <Link href={register && role ? "/auth/register" : "/"}>
            {register && role ? "Change role" : "Back to home"}
          </Link>
          {role && (
            <Badge tone="green">
              {role === "tutor" ? "Tutor" : "Parent"} account
            </Badge>
          )}
        </div>
        <div className="auth-form-wrap">
          <div className="auth-form">
            {(verifyMode || recover) && (
              <span className="feature-icon">
                {recover ? <RotateCcw size={22} /> : <MailCheck size={22} />}
              </span>
            )}
            <h1>{title}</h1>
            <p>
              {verifyMode
                ? challenge?.mfa_setup_id
                  ? "Add this secret to your authenticator, then enter its six-digit code."
                  : `Enter the six-digit verification code sent to ${email || "your registered email"}.`
                : recover
                  ? "Enter your registered email address. We’ll help you reset your password."
                  : register
                    ? role
                      ? "Create your account and take the next step."
                      : "Choose how you’d like to join TutorConnect PK."
                    : "Sign in to continue your learning journey."}
            </p>
            {register && !role ? (
              <>
                <Link className="role-option" href="/auth/register?role=parent">
                  <span className="feature-icon">
                    <Users />
                  </span>
                  <div>
                    <strong>I’m looking for a tutor</strong>
                    <p>Find the right support for your child.</p>
                  </div>
                </Link>
                <Link className="role-option" href="/auth/register?role=tutor">
                  <span className="feature-icon">
                    <GraduationCap />
                  </span>
                  <div>
                    <strong>I want to teach</strong>
                    <p>Connect with families and grow your impact.</p>
                  </div>
                </Link>
              </>
            ) : (
              <form onSubmit={submit}>
                <ErrorBox message={error} />
                {message && <div className="success-box">{message}</div>}
                {verifyMode ? (
                  <>
                    {challenge?.secret && (
                      <div className="info-box">
                        <span className="tiny">Authenticator setup secret</span>
                        <div
                          className="mono"
                          style={{ wordBreak: "break-all", marginTop: 6 }}
                        >
                          {challenge.secret}
                        </div>
                      </div>
                    )}
                    <Field
                      label={
                        challenge?.mfa_setup_id
                          ? "Authenticator code"
                          : "Verification code"
                      }
                    >
                      <input
                        className="code-input"
                        aria-label="Verification code"
                        autoComplete="one-time-code"
                        inputMode="numeric"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        required
                        value={code}
                        onChange={(e) =>
                          setCode(e.target.value.replace(/\D/g, ""))
                        }
                      />
                    </Field>
                    {reset && (
                      <Field label="New password">
                        <input
                          type="password"
                          autoComplete="new-password"
                          required
                          minLength={10}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                        />
                      </Field>
                    )}
                  </>
                ) : (
                  <>
                    {register && (
                      <Field label="Full name">
                        <input
                          name="name"
                          placeholder={
                            role === "parent"
                              ? "e.g. Sadaf Kamran"
                              : "e.g. Ahmed Hassan"
                          }
                          autoComplete="name"
                          required
                          minLength={2}
                        />
                      </Field>
                    )}
                    <Field label="Email address">
                      <input
                        name="email"
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        autoComplete="email"
                        placeholder="you@example.com"
                        required
                      />
                    </Field>
                    {register && (
                      <div className="form-row">
                        <Field label="Phone number">
                          <input
                            name="phone"
                            placeholder="+92 300 1234567"
                            type="tel"
                            pattern="(?:\+92|0)?3[0-9]{9}"
                            title="Use +923001234567 or 03001234567 without spaces"
                            autoComplete="tel"
                            required
                          />
                        </Field>
                        <Field label="City">
                          <select name="city">
                            <option>Lahore</option>
                            <option>Islamabad</option>
                          </select>
                        </Field>
                      </div>
                    )}
                    {!recover && (
                      <Field label="Password">
                        <div className="password-wrap">
                          <input
                            name="password"
                            type={show ? "text" : "password"}
                            autoComplete={
                              register ? "new-password" : "current-password"
                            }
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder={
                              register
                                ? "At least 10 characters"
                                : "Enter your password"
                            }
                            required
                            minLength={register ? 10 : 1}
                          />
                          <button
                            type="button"
                            aria-label={
                              show ? "Hide password" : "Show password"
                            }
                            onClick={() => setShow(!show)}
                          >
                            {show ? <EyeOff size={18} /> : <Eye size={18} />}
                          </button>
                        </div>
                      </Field>
                    )}
                    {register && (
                      <>
                        <Field label="Confirm password">
                          <input
                            type="password"
                            name="confirm"
                            autoComplete="new-password"
                            placeholder="Re-enter your password"
                            required
                            minLength={10}
                          />
                        </Field>
                        <label className="check-label">
                          <input name="terms" type="checkbox" required />
                          <span>
                            I accept the{" "}
                            <Link className="text-link" href="/legal/terms">
                              Terms of Service
                            </Link>{" "}
                            and{" "}
                            <Link className="text-link" href="/legal/privacy">
                              Privacy Notice
                            </Link>
                            .
                          </span>
                        </label>
                        <label className="check-label">
                          <input name="messaging" type="checkbox" />
                          <span>
                            I’d like optional WhatsApp updates about relevant
                            opportunities and demos.
                          </span>
                        </label>
                      </>
                    )}
                    {!register && !recover && (
                      <>
                        <div className="row between">
                          <label className="check-label">
                            <ShieldCheck size={15} /> Secure sign-in
                          </label>
                          <Link
                            className="text-link"
                            href="/auth/forgot-password"
                          >
                            Forgot password?
                          </Link>
                        </div>
                        <details>
                          <summary
                            className="tiny"
                            style={{ cursor: "pointer" }}
                          >
                            Agency staff? Enter your authenticator code
                          </summary>
                          <Field label="Authenticator code">
                            <input
                              name="otp"
                              inputMode="numeric"
                              placeholder="Six-digit code"
                              autoComplete="one-time-code"
                              maxLength={6}
                            />
                          </Field>
                        </details>
                      </>
                    )}
                  </>
                )}
                <Button type="submit" className="full" disabled={busy}>
                  {busy
                    ? "Please wait…"
                    : verifyMode
                      ? "Verify & continue"
                      : recover
                        ? "Send reset code"
                        : register
                          ? `Create ${role} account`
                          : "Sign in"}
                </Button>
              </form>
            )}
            {challenge?.development_code && verifyMode && (
              <div className="development-hint">
                Local development delivery:{" "}
                <strong className="mono">{challenge.development_code}</strong>.
                Production sends this code through the configured email service.
              </div>
            )}
            {verifyMode && (
              <Button
                variant="ghost"
                className="full"
                style={{ marginTop: 12 }}
                onClick={async () => {
                  setError("");
                  try {
                    const r = await post(
                      reset ? "/auth/recover" : "/auth/resend",
                      { email },
                    );
                    setChallenge(r);
                    sessionStorage.setItem(
                      "tc_verification",
                      JSON.stringify({ challenge: r, email, reset }),
                    );
                    setMessage("A new code has been requested.");
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                Resend code
              </Button>
            )}
            <div className="auth-switch">
              {register ? (
                <>
                  Already registered? <Link href="/auth/sign-in">Sign in</Link>
                </>
              ) : (
                <>
                  New to TutorConnect PK?{" "}
                  <Link href="/auth/register">Create an account</Link>
                </>
              )}
            </div>
          </div>
        </div>
        <footer className="auth-footer">
          © {new Date().getFullYear()} TutorConnect PK
        </footer>
      </main>
    </div>
  );
}
export default function AuthPage() {
  return (
    <Suspense>
      <AuthContent />
    </Suspense>
  );
}
