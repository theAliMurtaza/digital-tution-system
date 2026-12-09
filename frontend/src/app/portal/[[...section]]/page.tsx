"use client";
import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import { usePortal } from "@/components/portal-shell";
import { FollowUps, Feedback } from "@/components/followups-ui";
import { Dashboard } from "@/components/dashboard";
import { Marketplace } from "@/components/marketplace";
import { Requests, RequestForm, Students } from "@/components/requests";
import { Applications, Demos, Assignments } from "@/components/placements";
import { Commissions } from "@/components/finance-ui";
import { Profile, Support, Notifications } from "@/components/account-ui";
import {
  Directory,
  Matching,
  Intake,
  Reports,
  Audit,
  Staff,
} from "@/components/agency-ui";
import { Empty, Loading } from "@/components/shared";
function Content() {
  const { user } = usePortal();
  const params = useParams();
  const search = useSearchParams();
  const sections = params.section as string[] | undefined;
  const section = sections?.[0] || "";
  const allowed: Record<string, string[]> = {
    followups: ["admin", "manager", "coordinator"],
    feedback: ["parent", "tutor", "admin", "manager", "coordinator"],
    students: ["parent"],
    requests: ["parent", "coordinator", "manager", "admin"],
    shortlist: ["parent"],
    applications: ["tutor", "coordinator", "manager", "admin"],
    explore: ["tutor"],
    recommended: ["tutor"],
    saved: ["tutor"],
    intake: ["coordinator", "manager", "admin"],
    matching: ["coordinator", "manager", "admin"],
    directory: ["coordinator", "manager", "admin"],
    parents: ["coordinator", "manager", "admin"],
    verification: ["verification", "manager", "admin"],
    commissions: ["tutor", "finance", "manager", "admin"],
    reconciliation: ["finance", "manager", "admin"],
    reports: ["coordinator", "finance", "manager", "admin"],
    staff: ["admin"],
    audit: ["manager", "admin"],
    demos: ["tutor", "parent", "coordinator", "manager", "admin"],
    assignments: ["tutor", "parent", "coordinator", "manager", "admin"],
  };
  if (allowed[section] && !allowed[section].includes(user.role))
    return (
      <Empty
        title="This workspace needs a different permission"
        text="Your account does not have access to this section. Contact your agency administrator if your role needs to change."
      />
    );
  switch (section) {
    case "":
      return <Dashboard />;
    case "explore":
    case "recommended":
    case "saved":
      return (
        <>
          <div className="page-heading">
            <div>
              <h1>
                {section === "saved"
                  ? "Saved tuitions"
                  : section === "recommended"
                    ? "Recommended for you"
                    : "Explore tuitions"}
              </h1>
              <p>
                Find a connection that fits your expertise, location and
                availability.
              </p>
            </div>
          </div>
          <Marketplace
            saved={section === "saved"}
            recommended={section === "recommended"}
          />
        </>
      );
    case "requests":
      return sections?.[1] === "new" ? (
        <RequestForm editId={search.get("edit") || undefined} />
      ) : (
        <Requests />
      );
    case "students":
      return <Students />;
    case "applications":
    case "shortlist":
      return <Applications />;
    case "demos":
      return <Demos />;
    case "assignments":
      return <Assignments />;
    case "schedule":
      return <Assignments calendarOnly />;
    case "commissions":
      return <Commissions />;
    case "reconciliation":
      return <Commissions reconciliation />;
    case "profile":
      return <Profile />;
    case "settings":
      return <Profile settingsOnly />;
    case "support":
      return <Support />;
    case "notifications":
      return <Notifications />;
    case "directory":
      return <Directory />;
    case "parents":
      return <Directory parents />;
    case "verification":
      return <Directory verification />;
    case "matching":
      return <Matching />;
    case "intake":
      return <Intake />;
    case "reports":
      return <Reports />;
    case "audit":
      return <Audit />;
    case "staff":
      return <Staff />;
    case "followups":
      return <FollowUps />;
    case "feedback":
      return <Feedback />;
    default:
      return <Empty title="Page not found" />;
  }
}
export default function PortalPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Content />
    </Suspense>
  );
}
