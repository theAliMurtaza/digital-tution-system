"use client";
import { useState } from "react";
import {
  Wallet,
  Upload,
  Download,
  Check,
  FileText,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { api, post } from "@/lib/api";
import { pkr, date, label } from "@/lib/utils";
import { usePortal } from "./portal-shell";
import { useResource } from "./portal-hooks";
import { useAction, reasonField, options } from "./workflow-ui";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import {
  Stat,
  Status,
  ErrorBox,
  Loading,
  Empty,
  SectionTitle,
  Field,
  Badge,
} from "./shared";
export function Commissions({
  reconciliation = false,
}: {
  reconciliation?: boolean;
}) {
  const { user, toast } = usePortal();
  const { data, loading, error, reload } = useResource("/commissions");
  const { data: adjustments, reload: reloadAdjustments } = useResource(
    user.role === "tutor" ? "/notifications" : "/adjustments",
  );
  const { launch, dialog } = useAction(async () => {
    await reload();
    await reloadAdjustments();
  });
  const [payment, setPayment] = useState<any>(null);
  const [uploadError, setUploadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const staff = user.role !== "tutor";
  const all = data?.items || [];
  const payments = all.flatMap((c: any) =>
    c.payments.map((p: any) => ({ ...p, commission: c })),
  );
  const verify = (p: any, action: string) =>
    launch({
      title:
        action === "verified"
          ? "Verify received funds"
          : "Reject payment proof",
      description:
        "Verify the actual bank or wallet receipt. An uploaded screenshot alone is not confirmation of payment.",
      fields: [
        {
          ...reasonField,
          label:
            action === "verified"
              ? "Reconciliation evidence / statement reference"
              : "Rejection reason",
        },
      ],
      run: (v) =>
        post(`/admin/payments/${p.id}/verify`, { action, reason: v.reason }),
      success:
        action === "verified"
          ? "Payment verified. Balance and receipt updated."
          : "Proof rejected with feedback.",
    });
  const adjustment = (c: any) =>
    launch({
      title: "Request financial adjustment",
      description:
        "Another authorized officer must approve. Original ledger entries remain unchanged.",
      fields: [
        {
          name: "kind",
          label: "Adjustment type",
          type: "select",
          options: options(["waiver", "reversal", "refund", "fee_correction"]),
        },
        { name: "amount", label: "Amount (PKR)", type: "number", min: 1 },
        reasonField,
      ],
      run: (v) => post(`/commissions/${c.id}/adjustments`, v),
      success: "Adjustment submitted for independent approval.",
    });
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>
            {reconciliation
              ? "Payment reconciliation"
              : "Commissions & payments"}
          </h1>
          <p>
            {staff
              ? "Clear records, verified receipts and a traceable ledger."
              : "One transparent first-month commission. No recurring agency fees."}
          </p>
        </div>
        {staff && (
          <Button variant="outline" asChild>
            <a href="/api/v1/admin/reports/export">
              <Download size={17} />
              Export report
            </a>
          </Button>
        )}
      </div>
      <ErrorBox message={error} />
      {loading ? (
        <Loading />
      ) : (
        <>
          <div className="stats-grid">
            <Stat
              label="Commission billed"
              value={pkr(
                all.reduce((s: number, c: any) => s + Number(c.amount), 0),
              )}
              icon={Wallet}
            />
            <Stat
              label="Verified payments"
              value={pkr(
                payments
                  .filter((p: any) => p.status === "verified")
                  .reduce((s: number, p: any) => s + Number(p.amount), 0),
              )}
              icon={ShieldCheck}
            />
            <Stat
              label="Outstanding balance"
              value={pkr(
                all.reduce((s: number, c: any) => s + Number(c.balance), 0),
              )}
              icon={Wallet}
            />
            <Stat
              label="Proofs awaiting review"
              value={
                payments.filter((p: any) => p.status === "submitted").length
              }
              icon={FileText}
            />
          </div>
          {reconciliation ? (
            <section className="card table-card">
              <SectionTitle
                title="Payment review queue"
                text="Compare every proof with received funds before approval."
              />
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Tutor / transaction</th>
                      <th>Amount</th>
                      <th>Method</th>
                      <th>Status</th>
                      <th>Review</th>
                    </tr>
                  </thead>
                  <tbody>
                    {payments.map((p: any) => (
                      <tr key={p.id}>
                        <td>
                          <strong>{p.commission.tutor_name}</strong>
                          <small>{p.transaction_ref}</small>
                        </td>
                        <td>{pkr(p.amount)}</td>
                        <td>{p.method}</td>
                        <td>
                          <Status value={p.status} />
                        </td>
                        <td>
                          <div className="row">
                            <Button variant="outline" size="sm" asChild>
                              <a
                                href={`/api/v1/documents/${p.document_id}/download`}
                              >
                                View proof
                              </a>
                            </Button>
                            {p.status === "submitted" && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={() => verify(p, "verified")}
                                >
                                  Verify
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => verify(p, "rejected")}
                                >
                                  Reject
                                </Button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {!payments.length && (
                <Empty
                  title="No payment proofs to reconcile"
                  text="Submitted proofs will appear here. Balances change only after verification."
                />
              )}
            </section>
          ) : all.length ? (
            <div className="stack">
              {all.map((c: any) => (
                <article className="card" key={c.id}>
                  <div className="row between wrap">
                    <div>
                      <div className="row wrap">
                        <h3>{c.listing.title}</h3>
                        <Status value={c.status} />
                      </div>
                      <p className="muted" style={{ marginTop: 6 }}>
                        {c.listing.area} ·{" "}
                        {staff
                          ? c.tutor_name
                          : "One-time " + c.rate + "% commission"}{" "}
                        · Due {date(c.due_at)}
                      </p>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <span className="tiny">Outstanding balance</span>
                      <div className="amount-big">{pkr(c.balance)}</div>
                    </div>
                  </div>
                  <div className="row between wrap" style={{ marginTop: 22 }}>
                    <span className="tiny">
                      Original obligation {pkr(c.amount)} · Policy{" "}
                      {c.policy_version}
                    </span>
                    <div className="row wrap">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setExpanded(expanded === c.id ? null : c.id)
                        }
                      >
                        {expanded === c.id ? "Hide details" : "View ledger"}
                      </Button>
                      {staff ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => adjustment(c)}
                        >
                          Request adjustment
                        </Button>
                      ) : (
                        Number(c.balance) > 0 && (
                          <Button
                            size="sm"
                            onClick={() => {
                              setPayment(c);
                              setUploadError("");
                            }}
                          >
                            <Upload size={15} />
                            Submit payment proof
                          </Button>
                        )
                      )}
                    </div>
                  </div>
                  {expanded === c.id && (
                    <div style={{ marginTop: 22 }}>
                      <div className="info-box">{c.instructions}</div>
                      <h4 style={{ margin: "20px 0 8px" }}>Ledger history</h4>
                      {c.ledger.map((e: any) => (
                        <div className="list-row" key={e.id}>
                          <div>
                            <h3>{label(e.kind)}</h3>
                            <p>
                              {date(e.created_at)} · {e.reason}
                            </p>
                          </div>
                          <span className="price">{pkr(e.amount)}</span>
                        </div>
                      ))}
                      <h4 style={{ margin: "24px 0 8px" }}>
                        Payment proofs & receipts
                      </h4>
                      {c.payments.length ? (
                        c.payments.map((p: any) => (
                          <div className="list-row" key={p.id}>
                            <div>
                              <h3>
                                {pkr(p.amount)} · {p.method}
                              </h3>
                              <p>
                                {p.transaction_ref} ·{" "}
                                {p.reason || "Awaiting finance review"}
                              </p>
                            </div>
                            <div className="row wrap">
                              <Status value={p.status} />
                              {p.receipt && (
                                <Button variant="outline" size="sm" asChild>
                                  <a href={`/api/v1/payments/${p.id}/receipt`}>
                                    <Download size={14} />
                                    Receipt
                                  </a>
                                </Button>
                              )}
                              {staff && p.status === "submitted" && (
                                <>
                                  <Button variant="outline" size="sm" asChild>
                                    <a
                                      href={`/api/v1/documents/${p.document_id}/download`}
                                    >
                                      Proof
                                    </a>
                                  </Button>
                                  <Button
                                    size="sm"
                                    onClick={() => verify(p, "verified")}
                                  >
                                    Verify
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => verify(p, "rejected")}
                                  >
                                    Reject
                                  </Button>
                                </>
                              )}
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="muted">No payment proof submitted yet.</p>
                      )}
                    </div>
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="card">
              <Empty
                title="No commissions yet"
                text="An obligation is created once your agreed tuition start is confirmed."
              />
            </div>
          )}
          {staff && adjustments?.items?.length > 0 && (
            <section className="card" style={{ marginTop: 25 }}>
              <SectionTitle
                title="Adjustment approvals"
                text="Independent review preserves a trustworthy financial history."
              />
              {adjustments.items.map((a: any) => (
                <div className="list-row" key={a.id}>
                  <div>
                    <h3>
                      {label(a.kind)} · {pkr(a.amount)}
                    </h3>
                    <p>{a.reason}</p>
                  </div>
                  <div className="row">
                    <Status value={a.status} />
                    {a.status === "pending" && (
                      <Button
                        disabled={a.requested_by === user.id}
                        size="sm"
                        onClick={() =>
                          launch({
                            title: "Approve financial adjustment?",
                            description: a.reason,
                            run: () => post(`/adjustments/${a.id}/approve`),
                            success:
                              "Adjustment approved and recorded in the ledger.",
                          })
                        }
                      >
                        {a.requested_by === user.id
                          ? "Another reviewer required"
                          : "Approve"}
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </section>
          )}
        </>
      )}
      <Dialog
        open={!!payment}
        onOpenChange={(v) => {
          if (!v && !busy) setPayment(null);
        }}
        title="Submit a payment proof"
        description="Your balance changes only after finance verifies the funds received."
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setUploadError("");
            const f = new FormData(e.currentTarget);
            try {
              const file = f.get("proof") as File;
              if (!file?.size) throw new Error("Please select a payment proof");
              const upload = new FormData();
              upload.set("kind", "payment_proof");
              upload.set("file", file);
              const doc = await api("/documents", {
                method: "POST",
                body: upload,
              });
              await post(`/commissions/${payment.id}/payments`, {
                amount: f.get("amount"),
                method: f.get("method"),
                transaction_ref: f.get("transaction_ref"),
                document_id: doc.id,
              });
              toast("Proof submitted. Awaiting finance verification.");
              setPayment(null);
              await reload();
            } catch (err) {
              setUploadError((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <div className="info-box">{payment?.instructions}</div>
          <Field label="Amount paid (PKR)">
            <input
              name="amount"
              type="number"
              min="0.01"
              step="0.01"
              max={payment?.balance}
              defaultValue={payment?.balance}
              required
            />
          </Field>
          <div className="form-row">
            <Field label="Payment method">
              <select name="method">
                {["Bank transfer", "JazzCash", "Easypaisa", "Cash"].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </Field>
            <Field label="Transaction reference">
              <input
                name="transaction_ref"
                minLength={4}
                required
                placeholder="Unique bank / wallet reference"
              />
            </Field>
          </div>
          <Field label="Payment proof" hint="PDF, PNG or JPEG · maximum 10 MB">
            <input
              name="proof"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg"
              required
            />
          </Field>
          <ErrorBox message={uploadError} />
          <Button disabled={busy} type="submit">
            {busy ? "Uploading…" : "Submit for verification"}
          </Button>
        </form>
      </Dialog>
      {dialog}
    </>
  );
}
