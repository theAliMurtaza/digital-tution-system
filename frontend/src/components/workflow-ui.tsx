"use client";
import { useState } from "react";
import { Dialog } from "./ui/dialog";
import { Field, ErrorBox } from "./shared";
import { Button } from "./ui/button";
import { usePortal } from "./portal-shell";
export type FormField = {
  name: string;
  label: string;
  type?: string;
  value?: string;
  placeholder?: string;
  options?: { value: string; label: string }[];
  required?: boolean;
  min?: number;
  hint?: string;
};
export type ActionSpec = {
  title: string;
  description?: string;
  fields?: FormField[];
  submitLabel?: string;
  run: (values: Record<string, any>) => Promise<any>;
  success?: string;
};
export function useAction(reload?: () => Promise<void>) {
  const [action, setAction] = useState<ActionSpec | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { toast } = usePortal();
  const launch = (spec: ActionSpec) => {
    setError("");
    setAction(spec);
  };
  const dialog = (
    <Dialog
      open={!!action}
      onOpenChange={(value) => {
        if (!value && !busy) setAction(null);
      }}
      title={action?.title || ""}
      description={action?.description}
    >
      <form
        key={action?.title}
        onSubmit={async (e) => {
          e.preventDefault();
          if (!action) return;
          const values = Object.fromEntries(new FormData(e.currentTarget));
          setBusy(true);
          setError("");
          try {
            await action.run(values);
            toast(action.success || "Your changes have been saved.");
            setAction(null);
            await reload?.();
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {action?.fields?.map((f) => (
          <Field key={f.name} label={f.label} hint={f.hint}>
            {f.type === "textarea" ? (
              <textarea
                name={f.name}
                defaultValue={f.value}
                placeholder={f.placeholder}
                required={f.required !== false}
              />
            ) : f.type === "select" ? (
              <select
                name={f.name}
                defaultValue={f.value}
                required={f.required !== false}
              >
                {f.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                name={f.name}
                type={f.type || "text"}
                defaultValue={f.value}
                placeholder={f.placeholder}
                min={f.min}
                required={f.required !== false}
              />
            )}
          </Field>
        ))}
        <ErrorBox message={error} />
        <div className="form-actions">
          <Button
            type="button"
            variant="outline"
            onClick={() => setAction(null)}
            disabled={busy}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "Saving…" : action?.submitLabel || "Confirm"}
          </Button>
        </div>
      </form>
    </Dialog>
  );
  return { launch, dialog };
}
export const reasonField: FormField = {
  name: "reason",
  label: "Reason / review notes",
  type: "textarea",
  placeholder: "Record the reason for this change.",
};
export const options = (items: string[]) =>
  items.map((x) => ({ value: x, label: x }));
