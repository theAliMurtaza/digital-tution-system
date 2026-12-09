"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  MapPin,
  BookOpen,
  Check,
  ClipboardList,
  Send,
} from "lucide-react";
import { api, post, patch, Listing, opsRoles } from "@/lib/api";
import { pkr } from "@/lib/utils";
import { usePortal } from "./portal-shell";
import { useResource } from "./portal-hooks";
import { useAction, reasonField, options } from "./workflow-ui";
import { Button } from "./ui/button";
import {
  ErrorBox,
  Loading,
  Empty,
  Status,
  Badge,
  Field,
  SectionTitle,
} from "./shared";
const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export function Requests() {
  const { user, toast } = usePortal();
  const { data, loading, error, reload } = useResource("/requests");
  const [filter, setFilter] = useState("all");
  const { launch, dialog } = useAction(reload);
  const staff = opsRoles.includes(user.role);
  if (loading) return <Loading />;
  const items = (data?.items || []).filter(
    (l: Listing) => filter === "all" || l.status === filter,
  );
  const change = (row: Listing, status: string) =>
    launch({
      title:
        status === "open"
          ? "Publish this tuition?"
          : `Update tuition to ${status}`,
      description: "The guardian and existing applicants will be notified.",
      fields: status === "open" ? [] : [reasonField],
      run: (v) =>
        post(`/requests/${row.id}/status`, {
          action: status,
          reason: v.reason || "",
        }),
      success: "Tuition status updated.",
    });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{staff ? "Tuition requests" : "My tuition requests"}</h1>
          <p>
            {staff
              ? "Review, publish and manage opportunities across your regions."
              : "Follow every step of your child’s next learning connection."}
          </p>
        </div>
        <Button asChild>
          <Link href="/portal/requests/new">
            <Plus size={17} />
            New request
          </Link>
        </Button>
      </div>
      <div className="toolbar">
        <div className="tabs">
          {["all", "review", "open", "paused", "filled"].map((f) => (
            <button
              key={f}
              className={`tab ${f === filter ? "active" : ""}`}
              onClick={() => setFilter(f)}
            >
              {f === "all" ? "All requests" : f[0].toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>
      </div>
      <ErrorBox message={error} />
      {items.length ? (
        <div className="grid-3">
          {items.map((l: Listing) => (
            <article key={l.id} className="card stack">
              <div className="row between">
                <Badge tone="gray">{l.reference}</Badge>
                <Status value={l.status} />
              </div>
              <h3>{l.title}</h3>
              <p className="meta">
                <MapPin size={15} />
                {l.area}, {l.city}
              </p>
              <div className="info-box">
                <div className="row between">
                  <span>
                    {l.grade} · {l.curriculum}
                  </span>
                  <strong className="price">{pkr(l.fee)}</strong>
                </div>
                <p className="tiny" style={{ marginTop: 8 }}>
                  {l.days.join(", ")} · {l.schedule}
                </p>
              </div>
              <div className="row wrap" style={{ marginTop: "auto" }}>
                {staff &&
                  ["review", "draft", "paused", "expired"].includes(
                    l.status,
                  ) && (
                    <Button size="sm" onClick={() => change(l, "open")}>
                      Publish tuition
                    </Button>
                  )}
                {staff && l.status === "open" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => change(l, "paused")}
                  >
                    Pause
                  </Button>
                )}
                {l.status !== "filled" && (
                  <Button variant="outline" size="sm" asChild>
                    <Link href={`/portal/requests/new?edit=${l.id}`}>
                      Edit details
                    </Link>
                  </Button>
                )}
                {staff && !["filled", "cancelled"].includes(l.status) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => change(l, "cancelled")}
                  >
                    Cancel request
                  </Button>
                )}
                {l.status === "filled" && (
                  <Button size="sm" asChild>
                    <Link href="/portal/assignments">View placement</Link>
                  </Button>
                )}
                {l.status === "open" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          `${l.title} — ${l.area}, ${l.city}\n${l.grade} · ${l.days.length} days/week · ${pkr(l.fee)}/mo\n${window.location.origin}/opportunities/${l.id}`,
                        );
                        toast(
                          "Public listing summary copied. No private details included.",
                        );
                      } catch {
                        toast(
                          "Copy unavailable. Open the listing and copy its public URL.",
                        );
                      }
                    }}
                  >
                    Copy listing
                  </Button>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="card">
          <Empty
            title="No requests in this view"
            text="Create a new tuition request to get started."
          />
        </div>
      )}
      {dialog}
    </>
  );
}
export function RequestForm({ editId }: { editId?: string }) {
  const { user, toast } = usePortal();
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [parents, setParents] = useState<any[]>([]);
  const [existing, setExisting] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(!!editId);
  const [catalog, setCatalog] = useState<any>({});
  const staff = opsRoles.includes(user.role);
  useEffect(() => {
    api("/catalog")
      .then(setCatalog)
      .catch(() => {});
    if (staff)
      api("/admin/users?role=parent")
        .then((d) => setParents(d.items))
        .catch((e) => setError(e.message));
    if (editId)
      api("/requests")
        .then((d) => {
          setExisting(d.items.find((l: Listing) => l.id === editId) || null);
        })
        .catch((e) => setError(e.message))
        .finally(() => setLoading(false));
  }, [staff, editId]);
  if (loading) return <Loading />;
  return (
    <>
      <div className="page-heading">
        <div>
          <Link href="/portal/requests" className="text-link">
            Back to requests
          </Link>
          <h1 style={{ marginTop: 12 }}>
            {editId ? "Update tuition request" : "Let’s find the right tutor"}
          </h1>
          <p>
            Tell us a little about the learning needs. Your agency team will
            take it from here.
          </p>
        </div>
        <Badge tone="gray">
          <ShieldIcon />
          Private details protected
        </Badge>
      </div>
      <div className="card form-panel">
        <form
          key={existing?.id || "new"}
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            const f = new FormData(e.currentTarget);
            const data = {
              title: f.get("title"),
              city: f.get("city"),
              area: f.get("area"),
              private_address: f.get("private_address"),
              grade: f.get("grade"),
              curriculum: f.get("curriculum"),
              subjects: String(f.get("subjects"))
                .split(",")
                .map((x) => x.trim())
                .filter(Boolean),
              mode: f.get("mode"),
              schedule: f.get("schedule"),
              days: f.getAll("days"),
              fee: f.get("fee"),
              requirements: f.get("requirements"),
              notes: f.get("notes"),
              source: staff ? "Staff assisted intake" : "Parent portal",
              consent: f.get("consent") === "on",
              ...(staff ? { parent_id: f.get("parent_id") } : {}),
            };
            try {
              if (editId) await patch(`/requests/${editId}`, data);
              else await post("/requests", data);
              toast(
                editId
                  ? "Updated request sent for review."
                  : "Your request has been sent to the agency.",
              );
              router.push("/portal/requests");
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <SectionTitle
            title="Learning requirements"
            text="The details that help us build a thoughtful shortlist."
          />
          {staff && (
            <Field label="Guardian account">
              <select
                name="parent_id"
                defaultValue={existing?.parent_id}
                required
              >
                <option value="">Select a registered guardian</option>
                {parents.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name} · {p.city}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label="Request title">
            <input
              name="title"
              defaultValue={existing?.title}
              placeholder="e.g. O-Level Physics & Mathematics"
              required
              minLength={3}
            />
          </Field>
          <div className="form-row">
            <Field label="Student grade / class">
              <input
                name="grade"
                defaultValue={existing?.grade}
                placeholder="e.g. Grade 10"
                required
              />
            </Field>
            <Field label="Curriculum">
              <select
                name="curriculum"
                defaultValue={existing?.curriculum}
                required
              >
                <option value="">Select curriculum</option>
                {(
                  catalog.curricula || [
                    "O-Level",
                    "A-Level",
                    "IGCSE",
                    "FSc",
                    "Matric",
                  ]
                ).map((v: string) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </Field>
          </div>
          <Field
            label="Subjects"
            hint="Separate multiple subjects with commas."
          >
            <input
              name="subjects"
              defaultValue={existing?.subjects.join(", ")}
              placeholder="Physics, Mathematics"
              required
            />
          </Field>
          <hr />
          <SectionTitle
            title="Location & schedule"
            text="Only the approximate area is shown publicly."
          />
          <div className="form-row">
            <Field label="City">
              <select name="city" defaultValue={existing?.city || user.city}>
                {(catalog.cities || ["Lahore", "Islamabad"]).map(
                  (v: string) => (
                    <option key={v}>{v}</option>
                  ),
                )}
              </select>
            </Field>
            <Field label="Area / sector">
              <input
                name="area"
                defaultValue={existing?.area}
                placeholder="e.g. DHA Phase 5"
                required
                minLength={2}
              />
            </Field>
          </div>
          <Field
            label="Private address"
            hint="Restricted to your account and authorized agency operations."
          >
            <textarea
              name="private_address"
              defaultValue={existing?.private_address}
              placeholder="House, street and nearby landmark"
              required
              minLength={5}
            />
          </Field>
          <div className="form-row">
            <Field label="Teaching mode">
              <select name="mode" defaultValue={existing?.mode}>
                <option>Home tuition</option>
                <option>Online</option>
              </select>
            </Field>
            <Field label="Preferred time (Pakistan time)">
              <input
                name="schedule"
                defaultValue={existing?.schedule}
                placeholder="5:00 PM – 6:30 PM"
                required
              />
            </Field>
          </div>
          <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="tiny" style={{ marginBottom: 9 }}>
              Preferred days
            </legend>
            <div className="day-options">
              {days.map((d) => (
                <label className="day-option" key={d}>
                  <input
                    type="checkbox"
                    name="days"
                    value={d}
                    defaultChecked={(
                      existing?.days || ["Mon", "Tue", "Wed", "Thu", "Fri"]
                    ).includes(d)}
                  />
                  {d}
                </label>
              ))}
            </div>
          </fieldset>
          <hr />
          <SectionTitle title="Budget & preferences" />
          <Field label="Monthly budget (PKR)">
            <input
              name="fee"
              type="number"
              min={1}
              max={1000000}
              step="0.01"
              defaultValue={existing?.fee}
              placeholder="25000"
              required
            />
          </Field>
          <Field label="Tutor requirements">
            <textarea
              name="requirements"
              defaultValue={existing?.requirements}
              placeholder="Qualifications, relevant experience, or teaching preferences"
            />
          </Field>
          <Field label="Private notes for your coordinator">
            <textarea
              name="notes"
              defaultValue={existing?.notes}
              placeholder="Learning needs or anything else we should know"
            />
          </Field>
          <label className="check-label">
            <input name="consent" type="checkbox" required />
            <span>
              {staff
                ? "The guardian has authorized this request and the agency’s use of these details."
                : "I am the parent or authorized guardian and consent to the agency reviewing this request."}
            </span>
          </label>
          <ErrorBox message={error} />
          <div className="form-actions">
            <Button variant="outline" asChild>
              <Link href="/portal/requests">Cancel</Link>
            </Button>
            <Button type="submit" disabled={busy}>
              <Send size={17} />
              {busy ? "Submitting…" : "Submit for review"}
            </Button>
          </div>
        </form>
      </div>
    </>
  );
}
function ShieldIcon() {
  return <Check size={13} />;
}
export function Students() {
  const { data, loading, error, reload } = useResource("/students");
  const { launch, dialog } = useAction(reload);
  const open = (student?: any) =>
    launch({
      title: student ? "Update student profile" : "Add a student profile",
      description:
        "Use a first name or nickname. Student details are never public.",
      fields: [
        { name: "name", label: "First name / nickname", value: student?.name },
        { name: "grade", label: "Grade / class", value: student?.grade },
        {
          name: "curriculum",
          label: "Curriculum",
          type: "select",
          value: student?.curriculum,
          options: options(["O-Level", "A-Level", "IGCSE", "FSc", "Matric"]),
        },
        {
          name: "needs",
          label: "Learning needs",
          type: "textarea",
          value: student?.needs,
          required: false,
        },
      ],
      run: (v) =>
        student ? patch(`/students/${student.id}`, v) : post("/students", v),
      success: "Student profile saved.",
    });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Student profiles</h1>
          <p>A little context helps us find the right support.</p>
        </div>
        <Button onClick={() => open()}>
          <Plus size={17} />
          Add student
        </Button>
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : data?.items.length ? (
        <div className="grid-3">
          {data.items.map((s: any) => (
            <article className="card stack" key={s.id}>
              <span className="feature-icon">
                <BookOpen size={20} />
              </span>
              <h3>{s.name}</h3>
              <p className="muted">
                {s.grade} · {s.curriculum}
              </p>
              <p className="muted">
                {s.needs || "No additional learning needs recorded."}
              </p>
              <Button variant="outline" onClick={() => open(s)}>
                Edit profile
              </Button>
            </article>
          ))}
        </div>
      ) : (
        <div className="card">
          <Empty
            title="A profile for every learner"
            text="Add a minimal, private student profile to get started."
          />
        </div>
      )}
      {dialog}
    </>
  );
}
