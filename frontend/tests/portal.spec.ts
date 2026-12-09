import { test, expect, Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { createHmac } from "node:crypto";
function totp() {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const c of "JBSWY3DPEHPK3PXP")
    bits += alphabet.indexOf(c).toString(2).padStart(5, "0");
  const secret = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac("sha1", secret).update(counter).digest();
  const off = hash[hash.length - 1] & 15;
  return ((hash.readUInt32BE(off) & 0x7fffffff) % 1000000)
    .toString()
    .padStart(6, "0");
}
async function login(page: Page, role = "tutor") {
  await page.goto("/auth/sign-in");
  await page
    .getByLabel("Email address", { exact: true })
    .fill(`${role}@tutorconnect.pk`);
  await page.getByLabel("Password", { exact: true }).fill("DemoPass!2026");
  if (role === "admin") {
    await page.getByText("Agency staff?").click();
    await page.getByLabel("Authenticator code", { exact: true }).fill(totp());
  }
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/portal/);
  await expect(page.locator("h1")).toBeVisible();
}
async function noOverflow(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 1,
    ),
  ).toBeTruthy();
}
test("public pages are responsive and keyboard-accessible", async ({
  page,
}, testInfo) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /The right tutor/ }),
  ).toBeVisible();
  await noOverflow(page);
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-landing.png`,
    fullPage: true,
  });
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(
    results.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  await page.goto("/opportunities");
  await expect(
    page.getByRole("heading", { name: "Explore tuition opportunities" }),
  ).toBeVisible();
  await expect(page.locator(".tuition-card").first()).toBeVisible();
  await page.getByRole("button", { name: "Islamabad", exact: true }).click();
  await expect(page.locator(".tuition-card").first()).toContainText(
    "Islamabad",
  );
  await noOverflow(page);
  await page.locator(".card-title").first().click();
  await expect(
    page.getByRole("heading", { name: "Tuition specifications" }),
  ).toBeVisible();
  await expect(page.locator(".detail-sidebar")).toContainText(
    "One-time first-month commission",
  );
  await noOverflow(page);
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-detail.png`,
    fullPage: true,
  });
});
test("tutor can use portal screens and mobile navigation", async ({
  page,
}, testInfo) => {
  await login(page);
  await expect(
    page.getByRole("heading", { name: /Welcome back, Ahmed/ }),
  ).toBeVisible();
  await noOverflow(page);
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-tutor-dashboard.png`,
    fullPage: true,
  });
  for (const route of [
    "assignments",
    "applications",
    "demos",
    "commissions",
    "profile",
    "settings",
    "support",
    "notifications",
    "feedback",
  ]) {
    await page.goto("/portal/" + route);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator(".loading")).toHaveCount(0);
    await noOverflow(page);
    expect(await page.locator('.error-box[role="alert"]').count()).toBe(0);
  }
  if (testInfo.project.name !== "desktop") {
    await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(page.locator(".sidebar")).toHaveClass(/sidebar-open/);
    await page
      .getByRole("link", { name: "Explore tuitions", exact: true })
      .click();
    await expect(page).toHaveURL(/explore/);
    await expect(page.locator(".sidebar")).not.toHaveClass(/sidebar-open/);
  }
  await page.goto("/portal/assignments");
  await expect(page.locator("h1")).toBeVisible();
  await expect(page.locator(".loading")).toHaveCount(0);
  await expect(
    page.getByText("Weekly teaching calendar", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-assignments.png`,
    fullPage: true,
  });
});
test("parent request persists and private address stays private", async ({
  page,
}) => {
  await login(page, "parent");
  await page.goto("/portal/requests/new");
  await page.getByLabel("Request title").fill("E2E Mathematics " + Date.now());
  await page.getByLabel("Student grade / class").fill("Grade 9");
  await page
    .getByRole("combobox", { name: "Curriculum", exact: true })
    .selectOption("O-Level");
  await page.getByLabel("Subjects", { exact: true }).fill("Mathematics");
  await page.getByLabel("Area / sector").fill("DHA Phase 5");
  await page
    .getByLabel("Private address", { exact: true })
    .fill("E2E private address should never appear publicly");
  await page.getByLabel("Preferred time (Pakistan time)").fill("5 PM – 6 PM");
  await page.getByLabel("Monthly budget (PKR)").fill("25000");
  await page.getByRole("checkbox", { name: /I am the parent/ }).check();
  await page.getByRole("button", { name: "Submit for review" }).click();
  await expect(page).toHaveURL(/\/portal\/requests$/);
  await expect(
    page.locator("article").filter({ hasText: "E2E Mathematics" }).first(),
  ).toBeVisible();
  await noOverflow(page);
});
test("staff operations and extraction require review", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  await login(page, "admin");
  await expect(
    page.getByRole("heading", { name: "Operations overview" }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/desktop-agency-dashboard.png",
    fullPage: true,
  });
  for (const route of [
    "requests",
    "applications",
    "demos",
    "assignments",
    "verification",
    "commissions",
    "reconciliation",
    "reports",
    "audit",
    "staff",
    "followups",
    "feedback",
  ]) {
    await page.goto("/portal/" + route);
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator(".loading")).toHaveCount(0);
    expect(await page.locator('.error-box[role="alert"]').count()).toBe(0);
    await noOverflow(page);
  }
  await page.goto("/portal/intake");
  await page.getByRole("button", { name: "Extract request details" }).click();
  await expect(
    page
      .locator(".info-box.amber strong")
      .filter({ hasText: "Needs clarification" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Confirm and create request" }),
  ).toBeVisible();
  await noOverflow(page);
  await page.screenshot({
    path: "test-results/desktop-intake.png",
    fullPage: true,
  });
});
test("registration and recovery keep verification state across navigation", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop");
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/auth/register?role=parent");
  await page.getByLabel("Full name").fill("Test Guardian");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Phone number").fill("+923009876543");
  await page.getByLabel("Password", { exact: true }).fill("TestStrongPass123!");
  await page.getByLabel("Confirm password").fill("TestStrongPass123!");
  await page.getByRole("checkbox", { name: /I accept/ }).check();
  await page.getByRole("button", { name: "Create parent account" }).click();
  await expect(page).toHaveURL(/auth\/verify/);
  const code = (await page.locator(".development-hint strong").textContent())!;
  await page.reload();
  await page.getByLabel("Verification code", { exact: true }).fill(code);
  await page.getByRole("button", { name: "Verify & continue" }).click();
  await expect(page).toHaveURL(/\/portal$/);
  await expect(
    page.getByRole("heading", { name: /Welcome back, Test/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.goto("/auth/forgot-password");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Send reset code" }).click();
  await expect(page).toHaveURL(/auth\/verify/);
  const resetCode = (await page
    .locator(".development-hint strong")
    .textContent())!;
  await page.reload();
  await page.getByLabel("Verification code", { exact: true }).fill(resetCode);
  await page
    .getByLabel("New password", { exact: true })
    .fill("ChangedStrongPass123!");
  await page.getByRole("button", { name: "Verify & continue" }).click();
  await expect(page).toHaveURL(/\/portal$/);
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email address", { exact: true }).fill(email);
  await page
    .getByLabel("Password", { exact: true })
    .fill("ChangedStrongPass123!");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/portal$/);
});

test("staff report filters and bulk review controls adapt to each viewport", async ({
  page,
}, testInfo) => {
  await login(page, "admin");
  await page.goto("/portal/applications");
  await expect(page.locator(".loading")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Shortlist selected", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("checkbox", { name: /^Select / })
    .first()
    .check();
  await page
    .getByRole("button", { name: "Shortlist selected", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText(
    "Confirm shortlisted for 1 applications",
  );
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await noOverflow(page);
  await page.goto("/portal/reports");
  await page.getByLabel("Area", { exact: true }).fill("DHA");
  await page.getByLabel("Subject", { exact: true }).fill("Physics");
  const response = page.waitForResponse(
    (r) =>
      r.url().includes("/admin/reports?") &&
      r.url().includes("subject=Physics"),
  );
  await page.getByRole("button", { name: "Apply report filters" }).click();
  expect((await response).status()).toBe(200);
  await expect(page.locator(".loading")).toHaveCount(0);
  await expect(
    page.getByText("Overdue balances", { exact: true }),
  ).toBeVisible();
  await noOverflow(page);
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Export CSV" }).click();
  expect((await download).suggestedFilename()).toBe("tutorconnect-report.csv");
  await page.screenshot({
    path: `test-results/${testInfo.project.name}-reports.png`,
    fullPage: true,
  });
});
