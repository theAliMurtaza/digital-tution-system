"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  UserRound,
  Upload,
  Plus,
  ShieldCheck,
  LifeBuoy,
  Bell,
  Check,
  Download,
  Settings as SettingsIcon,
} from "lucide-react";
import { api, patch, post, staffRoles, opsRoles } from "@/lib/api";
import { date, label } from "@/lib/utils";
import { usePortal } from "./portal-shell";
import { useResource } from "./portal-hooks";
import { useAction, reasonField, options } from "./workflow-ui";
import { Button } from "./ui/button";
import {
  Avatar,
  Field,
  Status,
  Badge,
  ErrorBox,
  Loading,
  Empty,
  SectionTitle,
} from "./shared";
export function Profile({ settingsOnly = false }: { settingsOnly?: boolean }) {
  const { user, refreshUser, toast } = usePortal();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [docs, setDocs] = useState<any[]>([]);
  const p = user.profile;
  const loadDocs = () =>
    api("/documents")
      .then((d) => setDocs(d.items))
      .catch(() => {});
  useEffect(() => {
    if (user.role === "tutor") loadDocs();
  }, [user.role]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{settingsOnly ? "Account settings" : "My profile"}</h1>
          <p>
            {settingsOnly
              ? "Your preferences, privacy and account security."
              : "A thoughtful profile helps us find a thoughtful match."}
          </p>
        </div>
        <Badge tone={user.approval === "approved" ? "green" : "amber"}>
          <ShieldCheck size={14} />
          {user.role === "parent"
            ? "Guardian account"
            : user.approval === "approved"
              ? "Credentials reviewed"
              : "Verification " + user.approval}
        </Badge>
      </div>
      <div className="detail-layout">
        <section className="card form-panel">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setError("");
              setBusy(true);
              const f = new FormData(e.currentTarget);
              const split = (n: string) =>
                String(f.get(n) || "")
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean);
              const profile = settingsOnly
                ? {
                    ...p,
                    messaging: f.get("messaging") === "on",
                    language: f.get("language"),
                  }
                : {
                    ...p,
                    bio: f.get("bio") || p.bio,
                    education: f.get("education") || p.education,
                    experience: Number(f.get("experience") || 0),
                    subjects: split("subjects"),
                    curricula: split("curricula"),
                    languages: split("languages"),
                    areas: split("areas"),
                    radius: Number(f.get("radius") || 0),
                    fee_min: Number(f.get("fee_min") || 0),
                    fee_max: Number(f.get("fee_max") || 1000000),
                    schedule: f.get("schedule") || "",
                    mode: f.get("mode") || "Home tuition",
                    days: f.getAll("days"),
                  };
              try {
                await patch("/me", {
                  name: f.get("name"),
                  phone: user.phone,
                  city: f.get("city"),
                  profile,
                });
                await refreshUser();
                toast("Profile updated.");
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
              }
            }}
          >
            <div className="row">
              <Avatar name={user.name} large />
              <div>
                <h2>{user.name}</h2>
                <p className="muted">{user.email}</p>
              </div>
            </div>
            <hr />
            <SectionTitle title="Personal details" />
            <div className="form-row">
              <Field label="Full name">
                <input
                  name="name"
                  defaultValue={user.name}
                  required
                  minLength={2}
                />
              </Field>
              <Field label="City">
                <select name="city" defaultValue={user.city}>
                  <option>Lahore</option>
                  <option>Islamabad</option>
                </select>
              </Field>
            </div>
            <Field
              label="Verified phone number"
              hint="To correct your phone number, submit a support request for re-verification."
            >
              <input value={user.phone} readOnly />
            </Field>
            {settingsOnly ? (
              <>
                <hr />
                <SectionTitle title="Communication preferences" />
                <Field label="Preferred communication language">
                  <select
                    name="language"
                    defaultValue={p.language || "English"}
                  >
                    <option>English</option>
                    <option>Urdu</option>
                  </select>
                </Field>
                <label className="check-label">
                  <input
                    type="checkbox"
                    name="messaging"
                    defaultChecked={p.messaging}
                  />
                  <span>
                    Send optional opportunity and demo updates through
                    configured messaging channels. You can opt out at any time.
                  </span>
                </label>
                <div className="info-box">
                  Essential account and placement updates remain available in
                  your notification center. The interface is currently in
                  English.
                </div>
              </>
            ) : user.role === "tutor" ? (
              <>
                <Field label="Professional bio">
                  <textarea
                    name="bio"
                    defaultValue={p.bio}
                    placeholder="Your approach, experience and what you enjoy about teaching"
                  />
                </Field>
                <div className="form-row">
                  <Field label="Highest qualification">
                    <input
                      name="education"
                      defaultValue={p.education}
                      placeholder="MPhil Physics · University"
                    />
                  </Field>
                  <Field label="Years of experience">
                    <input
                      name="experience"
                      type="number"
                      min={0}
                      max={80}
                      defaultValue={p.experience || 0}
                    />
                  </Field>
                </div>
                <Field label="Subjects" hint="Separate with commas.">
                  <input
                    name="subjects"
                    defaultValue={p.subjects?.join(", ")}
                    placeholder="Physics, Mathematics"
                  />
                </Field>
                <div className="form-row">
                  <Field label="Curricula">
                    <input
                      name="curricula"
                      defaultValue={p.curricula?.join(", ")}
                      placeholder="O-Level, IGCSE"
                    />
                  </Field>
                  <Field label="Languages">
                    <input
                      name="languages"
                      defaultValue={p.languages?.join(", ")}
                      placeholder="English, Urdu"
                    />
                  </Field>
                </div>
                <hr />
                <SectionTitle title="Teaching preferences & availability" />
                <Field
                  label="Service areas"
                  hint="Separate with commas; use the area names shown on listings."
                >
                  <input
                    name="areas"
                    defaultValue={p.areas?.join(", ")}
                    placeholder="DHA Phase 5, Gulberg III"
                  />
                </Field>
                <div className="form-row">
                  <Field label="Travel radius (km)">
                    <input
                      name="radius"
                      type="number"
                      min={0}
                      max={100}
                      defaultValue={p.radius || 10}
                    />
                  </Field>
                  <Field label="Teaching mode">
                    <select name="mode" defaultValue={p.mode || "Home tuition"}>
                      <option>Home tuition</option>
                      <option>Online</option>
                    </select>
                  </Field>
                </div>
                <div className="form-row">
                  <Field label="Minimum fee (PKR)">
                    <input
                      name="fee_min"
                      type="number"
                      min={0}
                      defaultValue={p.fee_min || 20000}
                    />
                  </Field>
                  <Field label="Maximum fee (PKR)">
                    <input
                      name="fee_max"
                      type="number"
                      min={0}
                      defaultValue={p.fee_max || 50000}
                    />
                  </Field>
                </div>
                <Field label="Available time (Pakistan time)">
                  <input
                    name="schedule"
                    defaultValue={p.schedule}
                    placeholder="4:00 PM – 8:00 PM"
                  />
                </Field>
                <fieldset style={{ border: 0, padding: 0 }}>
                  <legend className="tiny" style={{ marginBottom: 10 }}>
                    Available days
                  </legend>
                  <div className="day-options">
                    {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map(
                      (d) => (
                        <label className="day-option" key={d}>
                          <input
                            type="checkbox"
                            name="days"
                            value={d}
                            defaultChecked={p.days?.includes(d)}
                          />
                          {d}
                        </label>
                      ),
                    )}
                  </div>
                </fieldset>
              </>
            ) : (
              <div className="info-box">
                Your student profiles and private learning requirements are
                managed separately in the parent portal.
              </div>
            )}
            <ErrorBox message={error} />
            <div className="form-actions">
              <Button disabled={busy} type="submit">
                {busy ? "Saving…" : "Save changes"}
              </Button>
            </div>
          </form>
        </section>
        <aside className="stack">
          {user.role === "tutor" && !settingsOnly && (
            <section className="card">
              <SectionTitle
                title="Verification documents"
                text="Private evidence for authorized reviewers only."
              />
              <form
                className="stack"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true);
                  setError("");
                  const f = new FormData(e.currentTarget);
                  try {
                    const result = await api("/documents", {
                      method: "POST",
                      body: f,
                    });
                    toast(
                      result.scan_status === "quarantined"
                        ? "File quarantined pending a clean scan."
                        : "Document uploaded for review.",
                    );
                    await loadDocs();
                  } catch (err) {
                    setError((err as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Field label="Document category">
                  <select name="kind">
                    <option value="identity">Identity evidence</option>
                    <option value="qualification">Qualification</option>
                    <option value="cv">CV / résumé</option>
                  </select>
                </Field>
                <div className="upload-zone">
                  <Upload
                    size={25}
                    style={{ margin: "0 auto 10px", color: "#5145ed" }}
                  />
                  <p>PDF, PNG or JPEG · up to 10 MB</p>
                  <input
                    aria-label="Choose verification document"
                    name="file"
                    type="file"
                    accept=".pdf,.png,.jpg,.jpeg"
                    required
                  />
                </div>
                <Button variant="outline" disabled={busy} type="submit">
                  Upload document
                </Button>
              </form>
              {docs.map((d) => (
                <div className="list-row" key={d.id}>
                  <div style={{ minWidth: 0 }}>
                    <h3>{label(d.kind)}</h3>
                    <p style={{ overflowWrap: "anywhere" }}>{d.filename}</p>
                    {d.reason && <p>{d.reason}</p>}
                  </div>
                  <Status value={d.status} />
                </div>
              ))}
            </section>
          )}
          <section className="card">
            <span className="feature-icon">
              <ShieldCheck size={20} />
            </span>
            <h3>Your data, handled with care.</h3>
            <p className="muted" style={{ marginTop: 12 }}>
              Private identity evidence is accessible only to authorized
              reviewers. Your home address is never part of a public tutor
              profile.
            </p>
            <Link
              href="/legal/privacy"
              className="text-link"
              style={{ display: "block", marginTop: 15 }}
            >
              Read privacy notice
            </Link>
          </section>
          {settingsOnly && (
            <section className="card stack">
              <h3>Account security</h3>
              <p className="muted">
                {staffRoles.includes(user.role)
                  ? "Authenticator verification is required for staff sign-in."
                  : "Your account uses a secure, expiring session."}
              </p>
              <Button variant="outline" asChild>
                <Link href="/auth/forgot-password">Reset password</Link>
              </Button>
              <Button variant="ghost" asChild>
                <Link href="/portal/support">
                  Request data export or deletion
                </Link>
              </Button>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
export function Support() {
  const { user } = usePortal();
  const search = useSearchParams();
  const { data, loading, error, reload } = useResource("/tickets");
  const { launch, dialog } = useAction(reload);
  const staff = opsRoles.includes(user.role);
  const open = () =>
    launch({
      title: "How can we help?",
      description:
        "For immediate danger, contact local emergency services. Safety cases go to restricted agency review.",
      fields: [
        {
          name: "category",
          label: "Category",
          type: "select",
          options: options([
            "General",
            "Replacement",
            "Cancellation",
            "Payment dispute",
            "Safety",
            "Privacy request",
            "Schedule change",
          ]),
        },
        { name: "subject", label: "Subject" },
        {
          name: "description",
          label: "Tell us what happened and your preferred resolution",
          type: "textarea",
        },
        {
          name: "assignment_id",
          label: "Assignment reference (optional)",
          value: search.get("assignment") || "",
          required: false,
        },
      ],
      run: (v) =>
        post("/tickets", { ...v, assignment_id: v.assignment_id || null }),
      success: "Your case has been created. We’ll keep you updated.",
    });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{staff ? "Support & escalations" : "Help & support"}</h1>
          <p>
            A real person, when you need one. Track your questions and
            resolutions here.
          </p>
        </div>
        <Button onClick={open}>
          <Plus size={17} />
          New support request
        </Button>
      </div>
      <div className="info-box purple row" style={{ marginBottom: 24 }}>
        <ShieldCheck size={20} />
        <span>
          Need a replacement, have a payment question, or want to report a
          safety concern? Choose the relevant category to reach the right team.
        </span>
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : data?.items.length ? (
        <div className="stack">
          {data.items.map((t: any) => (
            <article className="card" key={t.id}>
              <div className="row between wrap">
                <div className="row wrap">
                  <h3>{t.subject}</h3>
                  {t.priority === "urgent" && (
                    <Badge tone="red">Urgent safety review</Badge>
                  )}
                </div>
                <Status value={t.status} />
              </div>
              <p className="tiny" style={{ marginTop: 7 }}>
                {t.category} · {date(t.created_at)} · Case{" "}
                {t.id.slice(0, 8).toUpperCase()}
              </p>
              <p className="muted" style={{ marginTop: 17 }}>
                {t.description}
              </p>
              {t.resolution && (
                <div className="info-box green" style={{ marginTop: 16 }}>
                  <strong>Agency update:</strong> {t.resolution}
                </div>
              )}
              {staff && t.status !== "resolved" && (
                <div className="row" style={{ marginTop: 18 }}>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      launch({
                        title: "Start working on this case",
                        fields: [{ ...reasonField, required: false }],
                        run: (v) =>
                          post(`/tickets/${t.id}/status`, {
                            action: "in_progress",
                            reason: v.reason,
                          }),
                      })
                    }
                  >
                    Assign to me
                  </Button>
                  <Button
                    size="sm"
                    onClick={() =>
                      launch({
                        title: "Resolve this case",
                        fields: [
                          { ...reasonField, label: "Resolution and follow-up" },
                        ],
                        run: (v) =>
                          post(`/tickets/${t.id}/status`, {
                            action: "resolved",
                            reason: v.reason,
                          }),
                      })
                    }
                  >
                    Record resolution
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="card">
          <Empty
            title="We’re here when you need us"
            text="Your support requests and agency responses will appear here."
            action={
              <Button variant="outline" onClick={open}>
                Start a conversation
              </Button>
            }
          />
        </div>
      )}
      {dialog}
    </>
  );
}
export function Notifications() {
  const { data, loading, error, reload } = useResource("/notifications");
  const { toast } = usePortal();
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Notifications</h1>
          <p>
            The latest on your applications, demos, placements and payments.
          </p>
        </div>
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : (
        <div className="card">
          {data?.items.length ? (
            data.items.map((n: any) => (
              <div className="list-row" key={n.id}>
                <div className="row">
                  <span
                    className="feature-icon"
                    style={{ margin: 0, opacity: n.read ? 0.5 : 1 }}
                  >
                    <Bell size={18} />
                  </span>
                  <div>
                    <Link href={n.href}>
                      <h3>{n.title}</h3>
                    </Link>
                    <p>{n.body}</p>
                    <span className="tiny">{date(n.created_at, true)}</span>
                  </div>
                </div>
                {!n.read && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      await post(`/notifications/${n.id}/read`);
                      await reload();
                      toast("Marked as read.");
                    }}
                  >
                    <Check size={16} />
                    Mark read
                  </Button>
                )}
              </div>
            ))
          ) : (
            <Empty
              title="You’re all caught up"
              text="New updates will appear here."
            />
          )}
        </div>
      )}
    </>
  );
}
