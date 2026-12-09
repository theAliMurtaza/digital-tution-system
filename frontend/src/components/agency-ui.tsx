"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  ShieldCheck,
  Plus,
  Download,
  Search,
  Check,
  FileText,
  AlertTriangle,
  Users,
  Wallet,
  BarChart3,
} from "lucide-react";
import { api, post, Listing } from "@/lib/api";
import { pkr, date, label } from "@/lib/utils";
import { usePortal } from "./portal-shell";
import { useResource } from "./portal-hooks";
import { useAction, reasonField, options } from "./workflow-ui";
import { Button } from "./ui/button";
import {
  Field,
  Status,
  Avatar,
  Badge,
  Stat,
  SectionTitle,
  ErrorBox,
  Loading,
  Empty,
} from "./shared";
export function Directory({
  parents = false,
  verification = false,
}: {
  parents?: boolean;
  verification?: boolean;
}) {
  const { data, loading, error, reload } = useResource(
    `/admin/users?role=${parents ? "parent" : "tutor"}`,
  );
  const { data: documents, reload: reloadDocs } = useResource(
    verification ? "/documents" : "/catalog",
  );
  const { launch, dialog } = useAction(async () => {
    await reload();
    await reloadDocs();
  });
  const { user } = usePortal();
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState("");
  const items = (data?.items || []).filter((u: any) =>
    `${u.name} ${u.city} ${u.profile.subjects?.join(" ")}`
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  const reviewUser = (u: any, action: string) =>
    launch({
      title: `${label(action)} ${u.name}`,
      description:
        action === "approved"
          ? "Identity and qualification evidence must each be approved first. Credential review is not a safety guarantee."
          : undefined,
      fields: [reasonField],
      run: (v) =>
        post(`/admin/users/${u.id}/status`, { action, reason: v.reason }),
      success: "Account review recorded.",
    });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            {verification
              ? "Tutor verification"
              : parents
                ? "Parent relationships"
                : "Tutor directory"}
          </h1>
          <p>
            {verification
              ? "Review private evidence and record every approval decision."
              : parents
                ? "Guardian accounts and their tuition needs, within your region."
                : "Find qualified educators and review their teaching preferences."}
          </p>
        </div>
      </div>
      <div className="toolbar">
        <label className="search-box">
          <span className="sr-only">Search directory</span>
          <Search />
          <input
            className="input"
            placeholder="Search name, city or subject…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </label>
        <span className="tiny">
          {items.length} {parents ? "guardians" : "tutors"}
        </span>
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : items.length ? (
        <div className="stack">
          {items.map((u: any) => (
            <article className="card" key={u.id}>
              <div className="row between wrap">
                <div className="row">
                  <Avatar name={u.name} large />
                  <div>
                    <h3>{u.name}</h3>
                    <p className="muted" style={{ marginTop: 5 }}>
                      {u.profile.education || u.email || "Guardian account"} ·{" "}
                      {u.city}
                    </p>
                  </div>
                </div>
                <div className="row wrap">
                  <Status value={u.suspended ? "suspended" : u.approval} />
                  {verification && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelected(selected === u.id ? "" : u.id)}
                    >
                      {selected === u.id ? "Hide evidence" : "Review evidence"}
                    </Button>
                  )}
                </div>
              </div>
              {!parents && (
                <div className="row wrap" style={{ marginTop: 18 }}>
                  {u.profile.subjects?.map((s: string) => (
                    <Badge tone="gray" key={s}>
                      {s}
                    </Badge>
                  ))}
                  <span className="tiny">
                    {u.profile.experience || 0} years ·{" "}
                    {u.profile.schedule || "Availability not provided"}
                  </span>
                </div>
              )}
              {parents && (
                <div className="row between wrap" style={{ marginTop: 18 }}>
                  <p className="muted">{u.phone}</p>
                  <Button variant="outline" size="sm" asChild>
                    <Link href="/portal/requests">View tuition requests</Link>
                  </Button>
                </div>
              )}
              {verification && selected === u.id && (
                <div style={{ marginTop: 23 }}>
                  <SectionTitle title="Submitted documents" />
                  {documents?.items
                    ?.filter((d: any) => d.owner_id === u.id)
                    .map((d: any) => (
                      <div className="list-row" key={d.id}>
                        <div>
                          <h3>
                            {label(d.kind)} · {d.filename}
                          </h3>
                          <p>
                            Scan: {label(d.scan_status)}
                            {d.reason ? " · " + d.reason : ""}
                          </p>
                        </div>
                        <div className="row wrap">
                          <Status value={d.status} />
                          <Button variant="outline" size="sm" asChild>
                            <a href={`/api/v1/documents/${d.id}/download`}>
                              Download
                            </a>
                          </Button>
                          {d.status === "pending" &&
                            ["approved", "rejected"].map((action) => (
                              <Button
                                key={action}
                                size="sm"
                                variant={
                                  action === "approved" ? "default" : "ghost"
                                }
                                onClick={() =>
                                  launch({
                                    title: `${label(action)} document`,
                                    fields: [reasonField],
                                    run: (v) =>
                                      post(`/documents/${d.id}/review`, {
                                        action,
                                        reason: v.reason,
                                      }),
                                  })
                                }
                              >
                                {action === "approved" ? "Approve" : "Reject"}
                              </Button>
                            ))}
                        </div>
                      </div>
                    ))}
                  {!documents?.items?.some((d: any) => d.owner_id === u.id) && (
                    <p className="muted">No evidence uploaded yet.</p>
                  )}
                  <div className="row wrap" style={{ marginTop: 22 }}>
                    <Button size="sm" onClick={() => reviewUser(u, "approved")}>
                      Approve tutor
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => reviewUser(u, "rejected")}
                    >
                      Request corrections
                    </Button>
                  </div>
                </div>
              )}
              {["admin", "manager"].includes(user.role) && (
                <div className="row" style={{ marginTop: 18 }}>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      reviewUser(u, u.suspended ? "reactivated" : "suspended")
                    }
                  >
                    {u.suspended ? "Reactivate account" : "Suspend account"}
                  </Button>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <Empty title="No matching accounts" />
      )}
      {dialog}
    </>
  );
}
export function Matching() {
  const { data, loading, error } = useResource("/requests");
  const [selected, setSelected] = useState("");
  const [matches, setMatches] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (!selected) return;
    setBusy(true);
    api(`/matches/${selected}`)
      .then((d) => setMatches(d.items))
      .catch((e) => setErr(e.message))
      .finally(() => setBusy(false));
  }, [selected]);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Match the right tutor</h1>
          <p>Explainable compatibility, with human judgment at the center.</p>
        </div>
      </div>
      <div className="info-box purple" style={{ marginBottom: 24 }}>
        <Sparkles size={18} style={{ display: "inline", marginRight: 8 }} />
        Matching uses declared subjects, city, days, experience and fee
        preferences. Confirm exact timing and suitability before making an
        offer.
      </div>
      <Field label="Select tuition request">
        <select value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="">Choose a tuition</option>
          {data?.items
            ?.filter((l: Listing) => l.status === "open")
            .map((l: Listing) => (
              <option key={l.id} value={l.id}>
                {l.title} · {l.area}, {l.city}
              </option>
            ))}
        </select>
      </Field>
      <ErrorBox message={error || err} />
      {loading || busy ? (
        <Loading />
      ) : selected ? (
        <div className="grid-3" style={{ marginTop: 24 }}>
          {matches.map((m: any) => (
            <article className="card stack" key={m.tutor.id}>
              <div className="row between">
                <Avatar name={m.tutor.name} large />
                <Badge tone="green">{m.score}% compatibility</Badge>
              </div>
              <h3>{m.tutor.name}</h3>
              <p className="muted">{m.tutor.profile.education}</p>
              {Object.entries(m.factors).map(([k, v]: any) => (
                <div key={k}>
                  <div className="row between tiny">
                    <span>{k}</span>
                    <span>{v === null ? "Missing" : v + "%"}</span>
                  </div>
                  <div className="progress-track" style={{ margin: "6px 0 0" }}>
                    <span style={{ width: `${v || 0}%` }} />
                  </div>
                </div>
              ))}
              <p className="tiny">{m.explanation}</p>
              <Button variant="outline" asChild>
                <Link href="/portal/applications">Review applications</Link>
              </Button>
            </article>
          ))}
          {!matches.length && (
            <Empty
              title="No eligible matches yet"
              text="Review tutor verification, subjects, city and declared days. You can still review the directory and update incomplete profiles."
            />
          )}
        </div>
      ) : (
        <div className="card" style={{ marginTop: 24 }}>
          <Empty
            title="A thoughtful match starts with a request"
            text="Choose an open tuition to see eligible candidates and their score breakdown."
          />
        </div>
      )}
    </>
  );
}
export function Intake() {
  const { toast } = usePortal();
  const [message, setMessage] = useState(
    "Johar Town mein class 9 ke liye maths aur physics teacher chahiye. Timing 5 pm ke baad, budget 20k.",
  );
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [parents, setParents] = useState<any[]>([]);
  useEffect(() => {
    api("/admin/users?role=parent")
      .then((d) => setParents(d.items))
      .catch(() => {});
  }, []);
  const extract = async () => {
    setBusy(true);
    setError("");
    try {
      setResult(await post("/admin/extract", { message }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="row">
            <span className="feature-icon" style={{ margin: 0 }}>
              <Sparkles size={23} />
            </span>
            AI tuition extraction
          </h1>
          <p>
            Turn authorized messages into a structured, reviewed tuition
            request.
          </p>
        </div>
        <Badge>Staff approval required</Badge>
      </div>
      <ErrorBox message={error} />
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          setError("");
          setBusy(true);
          const f = new FormData(e.currentTarget);
          try {
            await post("/requests", {
              parent_id: f.get("parent_id"),
              title: f.get("title"),
              city: f.get("city"),
              area: f.get("area"),
              private_address: f.get("private_address"),
              grade: f.get("grade"),
              curriculum: f.get("curriculum"),
              subjects: String(f.get("subjects"))
                .split(",")
                .map((s) => s.trim())
                .filter(Boolean),
              mode: f.get("mode"),
              schedule: f.get("schedule"),
              fee: f.get("fee"),
              days: String(f.get("days"))
                .split(",")
                .map((s) => s.trim()),
              consent: f.get("consent") === "on",
              source: "Authorized staff-pasted message",
              requirements: "",
              notes: "",
            });
            toast("Request created for review. It has not been published.");
            setResult(null);
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <div className="extraction-grid">
          <section className="card">
            <h2>1. Original message</h2>
            <div className="row wrap">
              <Badge tone="gray">English</Badge>
              <Badge tone="gray">Urdu</Badge>
              <Badge>Roman Urdu</Badge>
            </div>
            <Field label="Authorized parent message">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Paste an authorized tuition request…"
                required
                minLength={10}
              />
            </Field>
            <div className="info-box">
              Only paste messages you are authorized to process. Unnecessary
              personal identifiers should be removed.
            </div>
            <div className="info-box purple">
              The local version uses conservative rule-based extraction. Unknown
              values stay blank for your review.
            </div>
            <Button
              type="button"
              className="full"
              disabled={busy}
              onClick={extract}
            >
              <Sparkles size={17} />
              {busy ? "Processing…" : "Extract request details"}
            </Button>
          </section>
          <section className="card" key={JSON.stringify(result?.fields)}>
            <div className="row between">
              <h2>2. Structured extraction</h2>
              <Badge tone="green">Editable</Badge>
            </div>
            {result ? (
              <>
                <Field label="Request title">
                  <input
                    name="title"
                    defaultValue={`${result.fields.grade} ${result.fields.subjects.join(" & ")}`}
                    required
                    minLength={3}
                  />
                </Field>
                <div className="form-row">
                  <Field label="City — confirm with guardian">
                    <select
                      name="city"
                      defaultValue={result.fields.city}
                      required
                    >
                      <option value="">Confirm city</option>
                      <option>Lahore</option>
                      <option>Islamabad</option>
                    </select>
                  </Field>
                  <Field label="Area">
                    <input
                      name="area"
                      defaultValue={result.fields.area}
                      required
                    />
                  </Field>
                </div>
                <div className="form-row">
                  <Field label="Student class">
                    <input
                      name="grade"
                      defaultValue={result.fields.grade}
                      required
                    />
                  </Field>
                  <Field label="Budget (PKR)">
                    <input
                      name="fee"
                      type="number"
                      min={1}
                      defaultValue={result.fields.fee || ""}
                      required
                    />
                  </Field>
                </div>
                <Field label="Subjects (comma separated)">
                  <input
                    name="subjects"
                    defaultValue={result.fields.subjects.join(", ")}
                    required
                  />
                </Field>
                <Field label="Schedule (Pakistan time)">
                  <input
                    name="schedule"
                    defaultValue={result.fields.schedule}
                    required
                  />
                </Field>
                <div className="form-row">
                  <Field label="Curriculum">
                    <select
                      name="curriculum"
                      defaultValue={result.fields.curriculum}
                      required
                    >
                      <option value="">Needs clarification</option>
                      {["Matric", "O-Level", "A-Level", "FSc", "IGCSE"].map(
                        (v) => (
                          <option key={v}>{v}</option>
                        ),
                      )}
                    </select>
                  </Field>
                  <Field label="Teaching mode">
                    <select
                      name="mode"
                      defaultValue={result.fields.mode}
                      required
                    >
                      <option value="">Needs clarification</option>
                      <option>Home tuition</option>
                      <option>Online</option>
                    </select>
                  </Field>
                </div>
                <Field label="Days (Mon, Tue, Wed…)">
                  <input
                    name="days"
                    placeholder="Mon, Tue, Wed, Thu, Fri"
                    required
                  />
                </Field>
              </>
            ) : (
              <Empty
                title="Ready when you are"
                text="Extract the original message to begin reviewing its fields."
              />
            )}
          </section>
          <section className="card">
            <h2>3. Review & confirm</h2>
            {result ? (
              <>
                <Badge tone={result.missing.length ? "amber" : "green"}>
                  {8 - result.missing.length} / 8 fields extracted
                </Badge>
                {result.missing.length > 0 && (
                  <div className="info-box amber">
                    <strong>Needs clarification</strong>
                    <p
                      className="tiny"
                      style={{ marginTop: 8, color: "inherit" }}
                    >
                      {result.missing.map(label).join(", ")}
                    </p>
                  </div>
                )}
                {result.possible_duplicates?.length > 0 && (
                  <div className="info-box amber">
                    <strong className="row">
                      <AlertTriangle size={16} />
                      Possible duplicate
                    </strong>
                    {result.possible_duplicates.map((d: any) => (
                      <p
                        key={d.id}
                        className="tiny"
                        style={{ marginTop: 6, color: "inherit" }}
                      >
                        {d.title} · {d.area}
                      </p>
                    ))}
                  </div>
                )}
                <Field label="Guardian account">
                  <select name="parent_id" required>
                    <option value="">Select guardian</option>
                    {parents.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Private address">
                  <textarea
                    name="private_address"
                    style={{ minHeight: 90 }}
                    required
                    minLength={5}
                    placeholder="Confirmed with guardian; never public"
                  />
                </Field>
                <label className="check-label">
                  <input name="consent" type="checkbox" required />
                  <span>
                    I have confirmed the extracted details and the guardian’s
                    authorization.
                  </span>
                </label>
                <div className="info-box purple">
                  <ShieldCheck size={17} style={{ marginBottom: 8 }} />
                  <p className="tiny" style={{ color: "inherit" }}>
                    Extraction never publishes or assigns a tutor. The created
                    request goes through the agency review queue.
                  </p>
                </div>
                <Button type="submit" className="full" disabled={busy}>
                  Confirm and create request
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setResult(null)}
                >
                  Discard extraction
                </Button>
              </>
            ) : (
              <p className="muted">
                Review completeness, resolve missing details, and confirm the
                request before saving.
              </p>
            )}
          </section>
        </div>
      </form>
    </>
  );
}
export function Reports() {
  const [city, setCity] = useState("");
  const [filters, setFilters] = useState({
    area: "",
    subject: "",
    status: "",
    coordinator: "",
    date_from: "",
    date_to: "",
    date_basis: "request_created",
  });
  const [applied, setApplied] = useState("");
  const query = new URLSearchParams(applied);
  if (city) query.set("city", city);
  const queryString = "?" + query.toString();
  const { data, loading, error } = useResource("/admin/reports" + queryString);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Reports & insights</h1>
          <p>
            Operational counts and verified financial records across your
            regions.
          </p>
        </div>
        <Button variant="outline" asChild>
          <a href={"/api/v1/admin/reports/export" + queryString}>
            <Download size={17} />
            Export CSV
          </a>
        </Button>
      </div>
      <select
        className="select"
        style={{ width: 200 }}
        aria-label="Report city"
        value={city}
        onChange={(e) => setCity(e.target.value)}
      >
        <option value="">All assigned regions</option>
        <option>Lahore</option>
        <option>Islamabad</option>
      </select>
      <form
        className="card"
        style={{ marginTop: 18, marginBottom: 24 }}
        onSubmit={(e) => {
          e.preventDefault();
          setApplied(
            new URLSearchParams(
              Object.fromEntries(
                Object.entries(filters).filter(([, value]) => value),
              ),
            ).toString(),
          );
        }}
      >
        <div className="grid-3">
          <Field label="Area">
            <input
              value={filters.area}
              onChange={(e) => setFilters({ ...filters, area: e.target.value })}
              placeholder="DHA Phase 5"
            />
          </Field>
          <Field label="Subject">
            <input
              value={filters.subject}
              onChange={(e) =>
                setFilters({ ...filters, subject: e.target.value })
              }
              placeholder="Physics"
            />
          </Field>
          <Field label="Publishing coordinator">
            <input
              value={filters.coordinator}
              onChange={(e) =>
                setFilters({ ...filters, coordinator: e.target.value })
              }
              placeholder="Staff name"
            />
          </Field>
          <Field label="Request status">
            <select
              value={filters.status}
              onChange={(e) =>
                setFilters({ ...filters, status: e.target.value })
              }
            >
              <option value="">All statuses</option>
              {[
                "draft",
                "review",
                "open",
                "paused",
                "filled",
                "expired",
                "cancelled",
              ].map((s) => (
                <option key={s} value={s}>
                  {label(s)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="From date (Pakistan)">
            <input
              type="date"
              value={filters.date_from}
              onChange={(e) =>
                setFilters({ ...filters, date_from: e.target.value })
              }
            />
          </Field>
          <Field label="Through date (Pakistan)">
            <input
              type="date"
              value={filters.date_to}
              onChange={(e) =>
                setFilters({ ...filters, date_to: e.target.value })
              }
            />
          </Field>
          <Field label="Date basis">
            <select
              value={filters.date_basis}
              onChange={(e) =>
                setFilters({ ...filters, date_basis: e.target.value })
              }
            >
              <option value="request_created">Request creation</option>
              <option value="commission_created">Commission creation</option>
            </select>
          </Field>
        </div>
        <Button type="submit">Apply report filters</Button>
      </form>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : (
        data && (
          <>
            <div className="stats-grid">
              <Stat label="Requests" value={data.listings} icon={FileText} />
              <Stat
                label="Applications"
                value={data.applications}
                icon={Users}
              />
              <Stat label="Active placements" value={data.active_assignments} />
              <Stat
                label="Outstanding balance"
                value={pkr(data.outstanding)}
                icon={Wallet}
              />
            </div>
            <div className="grid-2">
              <section className="card">
                <SectionTitle
                  title="Requests by city"
                  text="Distinct tuition requests in the selected region."
                />
                <div
                  className="chart-bars"
                  role="img"
                  aria-label={data.by_city
                    .map((c: any) => `${c.city}: ${c.requests} requests`)
                    .join(", ")}
                >
                  {data.by_city.map((c: any) => (
                    <div className="chart-column" key={c.city}>
                      <strong>{c.requests}</strong>
                      <div
                        style={{
                          height: Math.max(
                            8,
                            (c.requests /
                              Math.max(
                                1,
                                ...data.by_city.map((x: any) => x.requests),
                              )) *
                              95,
                          ),
                        }}
                      />
                      <span>{c.city}</span>
                    </div>
                  ))}
                </div>
              </section>
              <section className="card">
                <SectionTitle
                  title="Commission summary"
                  text="Billed obligations and actual verified payments."
                />
                {[
                  ["Billed commissions", data.billed],
                  ["Verified funds received", data.collected],
                  ["Outstanding balances", data.outstanding],
                  ["Overdue balances", data.overdue],
                  ["Net adjustments", data.adjustments],
                  ["Refunds recorded", data.refunded],
                  ["Waivers", data.waived],
                ].map(([l, v]) => (
                  <div className="list-row" key={l}>
                    <span className="muted">{l}</span>
                    <strong className="price">{pkr(v)}</strong>
                  </div>
                ))}
                <p className="tiny" style={{ marginTop: 20 }}>
                  {data.date_note}
                </p>
              </section>
            </div>
            <div className="grid-3" style={{ marginTop: 24 }}>
              {Object.entries(data.groups || {}).map(([group, entries]) => (
                <section className="card" key={group}>
                  <h3>{group}</h3>
                  {(entries as any[]).length ? (
                    (entries as any[]).map((entry) => (
                      <div className="list-row" key={entry.label}>
                        <span>{entry.label}</span>
                        <strong>{entry.count}</strong>
                      </div>
                    ))
                  ) : (
                    <p className="muted">No records in this selection.</p>
                  )}
                </section>
              ))}
            </div>
            <p className="tiny" style={{ marginTop: 18 }}>
              Generated {date(data.generated_at, true)} · Coordinator means the
              staff member who most recently published the request. Subject
              counts can overlap for requests with multiple subjects.
            </p>
          </>
        )
      )}
    </>
  );
}
export function Audit() {
  const { data, loading, error } = useResource("/admin/audit");
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Audit history</h1>
          <p>Who changed what, when and why. Records are append-only.</p>
        </div>
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : (
        <section className="card table-card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Actor / entity</th>
                  <th>Region</th>
                  <th>Reason</th>
                  <th>Pakistan time</th>
                </tr>
              </thead>
              <tbody>
                {data?.items.map((a: any) => (
                  <tr key={a.id}>
                    <td>{a.action}</td>
                    <td>
                      <strong className="mono">{a.actor_id.slice(0, 8)}</strong>
                      <small>{a.entity_id.slice(0, 8)}</small>
                    </td>
                    <td>{a.city}</td>
                    <td
                      style={{
                        whiteSpace: "normal",
                        minWidth: 200,
                        maxWidth: 350,
                      }}
                    >
                      {a.reason || "—"}
                    </td>
                    <td>{date(a.created_at, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
export function Staff() {
  const { data, loading, error, reload } = useResource("/admin/users");
  const { launch, dialog } = useAction(reload);
  const { toast } = usePortal();
  const [invitation, setInvitation] = useState<any>(null);
  const invite = () =>
    launch({
      title: "Invite a staff member",
      description:
        "Staff must verify their email and enroll an authenticator before access.",
      fields: [
        { name: "name", label: "Full name" },
        { name: "email", label: "Work email", type: "email" },
        {
          name: "role",
          label: "Role",
          type: "select",
          options: options([
            "coordinator",
            "verification",
            "finance",
            "manager",
          ]),
        },
        {
          name: "regions",
          label: "Assigned regions",
          placeholder: "Lahore, Islamabad",
        },
      ],
      run: async (v) => {
        const r = await post("/admin/staff", {
          ...v,
          regions: v.regions.split(",").map((x: string) => x.trim()),
        });
        setInvitation(r);
      },
      success: "Invitation created.",
    });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Staff & regions</h1>
          <p>Invite trusted staff with the minimum access they need.</p>
        </div>
        <Button onClick={invite}>
          <Plus size={17} />
          Invite staff
        </Button>
      </div>
      <ErrorBox message={error} />
      {invitation?.development_code && (
        <div className="development-hint" style={{ marginBottom: 20 }}>
          Development invitation code:{" "}
          <strong>{invitation.development_code}</strong>. Setup reference:{" "}
          <span className="mono">{invitation.challenge_id}</span>. In production
          this is delivered by email.
        </div>
      )}
      {loading ? (
        <Loading />
      ) : (
        <div className="card table-card">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Team member</th>
                  <th>Role</th>
                  <th>Assigned regions</th>
                  <th>Status</th>
                  <th>Access</th>
                </tr>
              </thead>
              <tbody>
                {data?.items
                  .filter((u: any) => !["tutor", "parent"].includes(u.role))
                  .map((u: any) => (
                    <tr key={u.id}>
                      <td>
                        <div className="row">
                          <Avatar name={u.name} />
                          <strong>{u.name}</strong>
                        </div>
                      </td>
                      <td>{label(u.role)}</td>
                      <td>{u.regions.join(", ")}</td>
                      <td>
                        <Status value={u.suspended ? "suspended" : "active"} />
                      </td>
                      <td>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            launch({
                              title: `${u.suspended ? "Reactivate" : "Disable"} staff access`,
                              fields: [reasonField],
                              run: (v) =>
                                post(`/admin/users/${u.id}/status`, {
                                  action: u.suspended
                                    ? "reactivated"
                                    : "suspended",
                                  reason: v.reason,
                                }),
                            })
                          }
                        >
                          {u.suspended ? "Reactivate" : "Disable"}
                        </Button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      <div className="grid-2" style={{ marginTop: 24 }}>
        <div className="card stack">
          <h3>Regional catalog</h3>
          <p className="muted">
            Add new cities, subjects, curricula and teaching modes. Referenced
            records are retained.
          </p>
          <Button
            variant="outline"
            onClick={() =>
              launch({
                title: "Add catalog value",
                fields: [
                  {
                    name: "kind",
                    label: "Catalog",
                    type: "select",
                    options: options([
                      "cities",
                      "areas",
                      "subjects",
                      "curricula",
                      "grades",
                      "modes",
                    ]),
                  },
                  { name: "value", label: "New value" },
                ],
                run: (v) => post("/admin/catalog", v),
              })
            }
          >
            Add catalog value
          </Button>
        </div>
        <div className="card stack">
          <h3>Commission policy</h3>
          <p className="muted">
            Changes apply only to future offers. Confirmed agreements keep their
            original policy snapshot.
          </p>
          <Button
            variant="outline"
            onClick={() =>
              launch({
                title: "Create a new policy version",
                fields: [
                  {
                    name: "version",
                    label: "Unique version",
                    placeholder: "2026-12-v2",
                  },
                  {
                    name: "rate_bps",
                    label: "Rate in basis points (5000 = 50%)",
                    type: "number",
                    value: "5000",
                    min: 0,
                  },
                  {
                    name: "due_days",
                    label: "Days after confirmed start",
                    type: "number",
                    value: "7",
                    min: 0,
                  },
                  {
                    name: "payment_instructions",
                    label: "Approved payment instructions",
                    type: "textarea",
                  },
                ],
                run: (v) =>
                  post("/admin/policy", {
                    ...v,
                    rate_bps: Number(v.rate_bps),
                    due_days: Number(v.due_days),
                  }),
              })
            }
          >
            Configure policy
          </Button>
        </div>
      </div>
      {dialog}
    </>
  );
}
