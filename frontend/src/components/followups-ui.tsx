"use client";
import { Plus, CalendarDays, Star } from "lucide-react";
import { post, opsRoles } from "@/lib/api";
import { date, label } from "@/lib/utils";
import { usePortal } from "./portal-shell";
import { useResource } from "./portal-hooks";
import { useAction, reasonField, options } from "./workflow-ui";
import { Button } from "./ui/button";
import { SectionTitle, Status, Loading, ErrorBox, Empty } from "./shared";
export function FollowUps() {
  const { data, loading, error, reload } = useResource("/followups");
  const { data: assignments } = useResource("/assignments");
  const { launch, dialog } = useAction(reload);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Follow-up tasks</h1>
          <p>
            Confirm starts, check in with families and record contact attempts.
          </p>
        </div>
        <Button
          onClick={() =>
            launch({
              title: "Schedule a follow-up",
              fields: [
                {
                  name: "assignment_id",
                  label: "Placement",
                  type: "select",
                  options: (assignments?.items || []).map((a: any) => ({
                    value: a.id,
                    label: a.listing.title + " · " + a.listing.area,
                  })),
                },
                { name: "title", label: "What needs to be checked?" },
                {
                  name: "due_at",
                  label: "Due (Pakistan time)",
                  type: "datetime-local",
                },
              ],
              run: (v) =>
                post("/followups", { ...v, due_at: v.due_at + ":00+05:00" }),
            })
          }
        >
          <Plus size={17} />
          New follow-up
        </Button>
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : (
        <div className="card">
          {data?.items.length ? (
            data.items.map((f: any) => (
              <div className="list-row" key={f.id}>
                <div>
                  <h3>{f.title}</h3>
                  <p>
                    {date(f.due_at, true)} · {f.owner}
                  </p>
                  {f.notes && <p>{f.notes}</p>}
                </div>
                <div className="row wrap">
                  <Status value={f.status} />
                  {f.status !== "completed" && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        launch({
                          title: "Record follow-up outcome",
                          fields: [
                            {
                              name: "action",
                              label: "Outcome",
                              type: "select",
                              options: options([
                                "completed",
                                "failed_contact",
                                "pending",
                              ]),
                            },
                            reasonField,
                          ],
                          run: (v) => post(`/followups/${f.id}/status`, v),
                        })
                      }
                    >
                      Record outcome
                    </Button>
                  )}
                </div>
              </div>
            ))
          ) : (
            <Empty
              title="No follow-ups scheduled"
              text="Create a check-in linked to a placement so nothing gets missed."
            />
          )}
        </div>
      )}
      {dialog}
    </>
  );
}
export function Feedback() {
  const { user } = usePortal();
  const { data, loading, error, reload } = useResource("/feedback");
  const { data: assignments } = useResource("/assignments");
  const { launch, dialog } = useAction(reload);
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Placement feedback</h1>
          <p>
            {user.role === "parent"
              ? "Share how the learning experience is going. Your comments stay private."
              : "Verified placement ratings, with private comments restricted to guardian and agency."}
          </p>
        </div>
        {user.role === "parent" && (
          <Button
            onClick={() =>
              launch({
                title: "Share placement feedback",
                fields: [
                  {
                    name: "assignment_id",
                    label: "Placement",
                    type: "select",
                    options: (assignments?.items || [])
                      .filter((a: any) =>
                        ["active", "completed"].includes(a.status),
                      )
                      .map((a: any) => ({
                        value: a.id,
                        label: a.listing.title + " · " + a.listing.area,
                      })),
                  },
                  {
                    name: "rating",
                    label: "Rating",
                    type: "select",
                    options: ["5", "4", "3", "2", "1"].map((x) => ({
                      value: x,
                      label: x + " out of 5",
                    })),
                  },
                  {
                    name: "comments",
                    label: "Private comments",
                    type: "textarea",
                    required: false,
                  },
                ],
                run: (v) =>
                  post(`/assignments/${v.assignment_id}/feedback`, {
                    rating: Number(v.rating),
                    comments: v.comments,
                  }),
              })
            }
          >
            <Star size={17} />
            Share feedback
          </Button>
        )}
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : (
        <div className="card">
          {data?.items.length ? (
            data.items.map((f: any) => (
              <div className="list-row" key={f.id}>
                <div>
                  <h3>
                    {f.rating} / 5 · Placement {f.assignment_id.slice(0, 8)}
                  </h3>
                  <p>
                    {f.comments ||
                      "Private comments are not shared with tutors."}
                  </p>
                  <p>{date(f.created_at)}</p>
                </div>
                <div className="row wrap">
                  <Status value={f.status} />
                  {opsRoles.includes(user.role) &&
                    f.status === "pending_review" && (
                      <Button
                        size="sm"
                        onClick={() =>
                          launch({
                            title: "Moderate placement feedback",
                            fields: [
                              {
                                name: "action",
                                label: "Decision",
                                type: "select",
                                options: options(["approved", "rejected"]),
                              },
                              reasonField,
                            ],
                            run: (v) => post(`/feedback/${f.id}/review`, v),
                          })
                        }
                      >
                        Review
                      </Button>
                    )}
                </div>
              </div>
            ))
          ) : (
            <Empty
              title="No placement feedback yet"
              text="Feedback is available after a verified placement begins."
            />
          )}
        </div>
      )}
      {dialog}
    </>
  );
}
