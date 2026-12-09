"use client";
import { useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Plus,
  Check,
  BookOpen,
  Wallet,
  Clock3,
  MapPin,
} from "lucide-react";
import { post, opsRoles } from "@/lib/api";
import { date, pkr, label } from "@/lib/utils";
import { usePortal } from "./portal-shell";
import { useResource } from "./portal-hooks";
import { useAction, reasonField, options } from "./workflow-ui";
import { Button } from "./ui/button";
import {
  Badge,
  Status,
  Loading,
  Empty,
  ErrorBox,
  Avatar,
  Stat,
  SectionTitle,
} from "./shared";
export function Applications() {
  const { user } = usePortal();
  const { data, loading, error, reload } = useResource("/applications");
  const { launch, dialog } = useAction(reload);
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState<string[]>([]);
  const staff = opsRoles.includes(user.role);
  const parent = user.role === "parent";
  const action = (a: any, next: string) =>
    launch({
      title: `${label(next)} application`,
      fields: next === "rejected" ? [reasonField] : [],
      run: (v) =>
        post(`/applications/${a.id}/status`, {
          action: next,
          reason: v.reason || "",
        }),
      success: "Application updated.",
    });
  const demo = (a: any) =>
    launch({
      title: "Schedule a demo",
      description:
        "Times are entered in Pakistan time. Overlapping demos are checked before saving.",
      fields: [
        {
          name: "starts_at",
          label: "Date & time (Pakistan)",
          type: "datetime-local",
        },
        {
          name: "duration",
          label: "Duration (minutes)",
          type: "number",
          value: "60",
          min: 30,
        },
        {
          name: "notes",
          label: "Coordination notes",
          type: "textarea",
          required: false,
        },
      ],
      run: (v) =>
        post("/demos", {
          application_id: a.id,
          starts_at: v.starts_at + ":00+05:00",
          duration: Number(v.duration),
          notes: v.notes,
        }),
      success: "Demo scheduled. Both parties will be notified.",
    });
  const offer = (a: any) =>
    launch({
      title: "Create a placement offer",
      description:
        "The tutor and guardian must both accept before staff can confirm.",
      fields: [
        {
          name: "fee",
          label: "Agreed monthly fee (PKR)",
          type: "number",
          value: a.listing.fee,
          min: 1,
        },
        { name: "start_date", label: "Agreed start date", type: "date" },
      ],
      run: (v) =>
        post("/offers", {
          application_id: a.id,
          fee: v.fee,
          start_date: v.start_date + "T00:00:00+05:00",
        }),
      success: "Offer created. Awaiting tutor and parent acceptance.",
    });
  const items = (data?.items || []).filter(
    (a: any) => filter === "all" || a.status === filter,
  );
  const bulk = (next: string) =>
    launch({
      title: `Confirm ${label(next).toLowerCase()} for ${selected.length} applications`,
      description:
        "Review the selected candidates before continuing. Each application keeps its own audit history. If any record has changed or is outside your region, the entire batch is rejected.",
      fields: [reasonField],
      submitLabel: `Confirm ${selected.length} changes`,
      run: async (values) => {
        await post("/applications/bulk", {
          ids: selected,
          action: next,
          reason: values.reason,
          confirmed: true,
        });
        setSelected([]);
      },
    });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            {parent
              ? "Your tutor shortlist"
              : staff
                ? "Application pipeline"
                : "My applications"}
          </h1>
          <p>
            {parent
              ? "Review approved candidates selected for your learning needs."
              : "Keep track of every application, from submission to placement."}
          </p>
        </div>
      </div>
      <div className="toolbar">
        <div className="tabs">
          {[
            "all",
            "submitted",
            "shortlisted",
            "demo",
            "offered",
            "accepted",
            "rejected",
          ].map((s) => (
            <button
              key={s}
              className={`tab ${filter === s ? "active" : ""}`}
              onClick={() => {
                setFilter(s);
                setSelected([]);
              }}
            >
              {label(s)}
            </button>
          ))}
        </div>
      </div>
      <ErrorBox message={error} />
      {staff && (
        <div className="row wrap" style={{ marginBottom: 18 }}>
          <span className="tiny">{selected.length} selected · maximum 50</span>
          <Button
            size="sm"
            variant="outline"
            disabled={!selected.length}
            onClick={() => bulk("shortlisted")}
          >
            Shortlist selected
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={!selected.length}
            onClick={() => bulk("rejected")}
          >
            Reject selected
          </Button>
          {!!selected.length && (
            <Button size="sm" variant="ghost" onClick={() => setSelected([])}>
              Clear selection
            </Button>
          )}
        </div>
      )}
      {loading ? (
        <Loading />
      ) : items.length ? (
        <div className="stack">
          {items.map((a: any) => (
            <article className="card" key={a.id}>
              <div className="row between wrap">
                <div className="row">
                  {staff &&
                    ["submitted", "shortlisted", "demo"].includes(a.status) && (
                      <input
                        type="checkbox"
                        aria-label={`Select ${a.tutor.name} for ${a.listing.title}`}
                        checked={selected.includes(a.id)}
                        disabled={
                          !selected.includes(a.id) && selected.length >= 50
                        }
                        onChange={(e) =>
                          setSelected(
                            e.target.checked
                              ? [...selected, a.id]
                              : selected.filter((id) => id !== a.id),
                          )
                        }
                      />
                    )}
                  <Avatar name={a.tutor.name} />
                  <div>
                    <h3>{a.listing.title}</h3>
                    <p className="meta" style={{ marginTop: 6 }}>
                      {staff || parent ? a.tutor.name + " · " : ""}
                      {a.listing.area}, {a.listing.city}
                    </p>
                  </div>
                </div>
                <Status value={a.status} />
              </div>
              <div className="row between wrap" style={{ marginTop: 20 }}>
                <div>
                  <p className="price">{pkr(a.listing.fee)}/mo</p>
                  <p className="tiny" style={{ marginTop: 6 }}>
                    Applied {date(a.created_at)} · {a.listing.curriculum}
                  </p>
                </div>
                <div className="row wrap">
                  {staff && a.status === "submitted" && (
                    <Button size="sm" onClick={() => action(a, "shortlisted")}>
                      Shortlist tutor
                    </Button>
                  )}
                  {staff && ["shortlisted", "demo"].includes(a.status) && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => demo(a)}
                      >
                        <CalendarDays size={15} />
                        Schedule demo
                      </Button>
                      <Button size="sm" onClick={() => offer(a)}>
                        Create offer
                      </Button>
                    </>
                  )}
                  {staff &&
                    ["submitted", "shortlisted", "demo"].includes(a.status) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => action(a, "rejected")}
                      >
                        Reject
                      </Button>
                    )}
                  {!staff &&
                    !parent &&
                    ["submitted", "shortlisted", "demo"].includes(a.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => action(a, "withdrawn")}
                      >
                        Withdraw
                      </Button>
                    )}
                  {a.status === "offered" && (
                    <Button size="sm" asChild>
                      <Link href="/portal/assignments">Review offer</Link>
                    </Button>
                  )}
                  {parent && (
                    <Button variant="outline" asChild size="sm">
                      <Link href="/portal/demos">View demo arrangements</Link>
                    </Button>
                  )}
                </div>
              </div>
              {a.note && (
                <p className="muted" style={{ marginTop: 15 }}>
                  {a.note}
                </p>
              )}
              {a.feedback && (
                <div className="info-box" style={{ marginTop: 15 }}>
                  <strong>Agency feedback:</strong> {a.feedback}
                </div>
              )}
              {parent && (
                <div className="info-box" style={{ marginTop: 15 }}>
                  <strong>{a.tutor.profile.education}</strong>
                  <p className="tiny" style={{ marginTop: 5 }}>
                    {a.tutor.profile.experience || 0} years’ experience ·{" "}
                    {a.tutor.profile.subjects?.join(", ")}
                  </p>
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="card">
          <Empty
            title={
              parent
                ? "Your shortlist is on its way"
                : "No applications in this view"
            }
            text={
              parent
                ? "Your coordinator will share approved, shortlisted tutors here."
                : "Explore suitable opportunities and submit your first application."
            }
          />
        </div>
      )}
      {dialog}
    </>
  );
}
export function Demos() {
  const { user } = usePortal();
  const { data, loading, error, reload } = useResource("/demos");
  const { launch, dialog } = useAction(reload);
  const staff = opsRoles.includes(user.role);
  const respond = (row: any, status: string) =>
    launch({
      title: label(status) + " demo",
      description:
        status === "accepted"
          ? "Confirm that the proposed time works for you."
          : undefined,
      fields: ["accepted"].includes(status) ? [] : [reasonField],
      run: (v) =>
        post(`/demos/${row.id}/respond`, {
          action: status,
          reason: v.reason || "",
        }),
      success: "Demo response recorded.",
    });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>{staff ? "Demo schedule" : "Demo sessions"}</h1>
          <p>
            Meet, connect and make sure it’s the right fit. All times shown in
            Pakistan time.
          </p>
        </div>
        {staff && (
          <Button variant="outline" asChild>
            <Link href="/portal/applications">
              <Plus size={17} />
              Schedule from shortlist
            </Link>
          </Button>
        )}
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : data?.items.length ? (
        <div className="grid-3">
          {data.items.map((d: any) => (
            <article className="card stack" key={d.id}>
              <div className="row between">
                <span className="feature-icon" style={{ margin: 0 }}>
                  <CalendarDays size={20} />
                </span>
                <Status value={d.status} />
              </div>
              <h3>{d.listing.title}</h3>
              <div>
                <p className="meta">
                  <CalendarDays size={15} />
                  {date(d.starts_at, true)}
                </p>
                <p className="meta" style={{ marginTop: 8 }}>
                  <Clock3 size={15} />
                  {d.duration} minutes · {d.tutor.name}
                </p>
                <p className="meta" style={{ marginTop: 8 }}>
                  <MapPin size={15} />
                  {d.listing.area}, {d.listing.city}
                </p>
              </div>
              <div className="info-box">
                <div className="row between">
                  <span>Tutor</span>
                  <Status value={d.tutor_response} />
                </div>
                <div className="row between" style={{ marginTop: 8 }}>
                  <span>Guardian</span>
                  <Status value={d.parent_response} />
                </div>
              </div>
              {d.notes && <p className="tiny">{d.notes}</p>}
              {d.status === "scheduled" && (
                <div className="row wrap">
                  {staff ? (
                    <>
                      <Button size="sm" onClick={() => respond(d, "completed")}>
                        Record completion
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => respond(d, "cancelled")}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button size="sm" onClick={() => respond(d, "accepted")}>
                        Confirm demo
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => respond(d, "reschedule_requested")}
                      >
                        Request new time
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => respond(d, "declined")}
                      >
                        Decline
                      </Button>
                    </>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      ) : (
        <div className="card">
          <Empty
            title="Your calendar is clear"
            text="Scheduled demos and invitations will appear here."
          />
        </div>
      )}
      {dialog}
    </>
  );
}
export function Assignments({
  calendarOnly = false,
}: {
  calendarOnly?: boolean;
}) {
  const { user } = usePortal();
  const { data, loading, error, reload } = useResource("/assignments");
  const { launch, dialog } = useAction(reload);
  const [filter, setFilter] = useState("active");
  const staff = opsRoles.includes(user.role);
  const all = data?.items || [];
  const active = all.filter((a: any) => a.status === "active");
  const items = all.filter((a: any) => filter === "all" || a.status === filter);
  const act = (row: any, action: string) =>
    launch({
      title:
        action === "accept"
          ? "Accept the placement terms"
          : action === "confirm"
            ? "Confirm this placement"
            : label(action),
      description:
        action === "accept"
          ? `Monthly fee ${pkr(row.fee)}. One-time commission ${pkr(row.commission)} (${row.rate}%), due after confirmed start. Policy ${row.policy_version}.`
          : action === "authorize_contact"
            ? "Record the guardian’s consent and the purpose of disclosure. This action is audited."
            : "Changes are recorded in the assignment history.",
      fields: ["accept", "confirm"].includes(action) ? [] : [reasonField],
      run: (v) =>
        post(
          `/assignments/${row.id}/${["accept", "decline"].includes(action) ? "respond" : action === "confirm" ? "confirm" : "status"}`,
          { action, reason: v.reason || "" },
        ),
      success: "Placement updated.",
    });
  const detail = (a: any) =>
    launch({
      title: a.listing.title,
      description: `${a.listing.days.join(", ")} · ${a.listing.schedule}. Start: ${date(a.start_date)}. ${a.contact ? `Authorized contact: ${a.contact.name}, ${a.contact.phone}. ${a.contact.address || ""}` : "Contact details remain protected until the agency authorizes disclosure."}`,
      submitLabel: "Done",
      run: async () => {},
      success: "Placement details reviewed.",
    });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            {calendarOnly
              ? "Weekly teaching schedule"
              : staff
                ? "Placement management"
                : "Active tuitions"}
          </h1>
          <p>
            {staff
              ? "Confirm agreements, record starts and manage the placement lifecycle."
              : "Your students, your schedule, and the connections you’re building."}
          </p>
        </div>
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : (
        <>
          <div className="stats-grid">
            <Stat label="Active tuitions" value={active.length} />
            <Stat
              label="Monthly value"
              value={pkr(
                active.reduce((s: number, a: any) => s + Number(a.fee), 0),
              )}
              icon={Wallet}
            />
            <Stat
              label="Weekly sessions"
              value={active.reduce(
                (s: number, a: any) => s + a.listing.days.length,
                0,
              )}
              icon={CalendarDays}
            />
            <Stat
              label="Awaiting confirmation"
              value={
                all.filter((a: any) => a.status === "pending_confirmation")
                  .length
              }
              icon={Clock3}
            />
          </div>
          {!calendarOnly && (
            <>
              <div className="toolbar">
                <div className="tabs">
                  {[
                    "active",
                    "pending_confirmation",
                    "confirmed",
                    "completed",
                    "cancelled",
                    "replacement_requested",
                    "all",
                  ].map((f) => (
                    <button
                      key={f}
                      className={`tab ${filter === f ? "active" : ""}`}
                      onClick={() => setFilter(f)}
                    >
                      {label(f)} {f === "active" ? `(${active.length})` : ""}
                    </button>
                  ))}
                </div>
              </div>
              {items.length ? (
                <div className="grid-3">
                  {items.map((a: any) => (
                    <article className="card assignment-card" key={a.id}>
                      <div className="row between wrap">
                        <Status value={a.status} />
                        <span className="tiny mono">{date(a.start_date)}</span>
                      </div>
                      <h3>{a.listing.title}</h3>
                      <p>
                        {a.listing.area}, {a.listing.city}
                      </p>
                      <p style={{ color: "var(--foreground)" }}>
                        {a.listing.days.join(", ")} · {a.listing.schedule}
                      </p>
                      {a.status === "pending_confirmation" && (
                        <div className="info-box">
                          <div className="row between">
                            <span>Tutor acceptance</span>
                            <Status
                              value={a.tutor_accepted ? "accepted" : "pending"}
                            />
                          </div>
                          <div className="row between" style={{ marginTop: 8 }}>
                            <span>Parent confirmation</span>
                            <Status
                              value={
                                a.parent_confirmed ? "accepted" : "pending"
                              }
                            />
                          </div>
                          <p className="tiny" style={{ marginTop: 10 }}>
                            One-time commission: {pkr(a.commission)} · {a.rate}%
                          </p>
                        </div>
                      )}
                      <div className="card-footer">
                        <span className="price">{pkr(a.fee)}/mo</span>
                        <Button size="sm" onClick={() => detail(a)}>
                          View details
                        </Button>
                      </div>
                      <div className="row wrap">
                        {a.status === "pending_confirmation" &&
                          (staff ? (
                            <Button
                              size="sm"
                              disabled={
                                !a.tutor_accepted || !a.parent_confirmed
                              }
                              onClick={() => act(a, "confirm")}
                            >
                              Confirm placement
                            </Button>
                          ) : (
                            <>
                              <Button
                                size="sm"
                                disabled={
                                  user.role === "tutor"
                                    ? a.tutor_accepted
                                    : a.parent_confirmed
                                }
                                onClick={() => act(a, "accept")}
                              >
                                Accept terms
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => act(a, "decline")}
                              >
                                Decline
                              </Button>
                            </>
                          ))}
                        {staff && a.status === "confirmed" && (
                          <Button size="sm" onClick={() => act(a, "active")}>
                            Confirm tuition started
                          </Button>
                        )}
                        {staff &&
                          ["confirmed", "active"].includes(a.status) &&
                          !a.contact_authorized && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => act(a, "authorize_contact")}
                            >
                              Authorize contact
                            </Button>
                          )}
                        {staff && a.status === "active" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => act(a, "completed")}
                          >
                            Complete tuition
                          </Button>
                        )}
                        {staff && a.status === "replacement_requested" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => act(a, "reopen_replacement")}
                          >
                            Reopen for replacement
                          </Button>
                        )}
                        {!staff &&
                          ["active", "confirmed"].includes(a.status) && (
                            <Button size="sm" variant="ghost" asChild>
                              <Link href={`/portal/support?assignment=${a.id}`}>
                                Request help or replacement
                              </Link>
                            </Button>
                          )}
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="card">
                  <Empty
                    title="No tuitions in this view"
                    text="Accepted offers and confirmed placements will appear here."
                  />
                </div>
              )}
            </>
          )}
          <section className="card" style={{ marginTop: 28 }}>
            <SectionTitle
              title="Weekly teaching calendar"
              text="Recurring agreed sessions · Pakistan time"
            />
            <div className="calendar-grid">
              {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => (
                <div className="calendar-day" key={day}>
                  <strong>{day}</strong>
                  {active
                    .filter((a: any) => a.listing.days.includes(day))
                    .map((a: any) => (
                      <div className="calendar-event" key={a.id}>
                        <p>{a.listing.schedule}</p>
                        <span>{a.listing.title}</span>
                      </div>
                    ))}
                  {!active.some((a: any) => a.listing.days.includes(day)) && (
                    <span className="tiny">No sessions</span>
                  )}
                </div>
              ))}
            </div>
          </section>
        </>
      )}
      {dialog}
    </>
  );
}
