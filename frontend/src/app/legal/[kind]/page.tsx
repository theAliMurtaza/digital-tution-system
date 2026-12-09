import { PublicNav, PublicFooter } from "@/components/public-nav";
export default async function Legal({
  params,
}: {
  params: Promise<{ kind: string }>;
}) {
  const { kind } = await params;
  const privacy = kind === "privacy";
  return (
    <>
      <PublicNav />
      <main id="main" className="legal-page">
        <span className="eyebrow">TUTORCONNECT PK · VERSION 2026-12-V1</span>
        <h1 style={{ marginTop: 16 }}>
          {privacy ? "Privacy notice" : "Terms of service"}
        </h1>
        <div className="info-box amber">
          Development policy draft. The agency must review and approve this
          notice before accepting real users.
        </div>
        {(privacy
          ? [
              [
                "What we collect",
                "We use guardian and tutor contact details, teaching preferences, minimal guardian-managed student records, application history and financial records to coordinate tuition placements. Identity and qualification documents are restricted to authorized reviewers.",
              ],
              [
                "Who can see your information",
                "Public listings contain only approximate area and learning requirements. Child names, exact addresses and parent contact details are excluded. A selected tutor receives contact details only following recorded consent and agency authorization.",
              ],
              [
                "Your choices",
                "Optional messaging consent can be withdrawn in Settings. Use Help & Support to request correction, access, export or deletion. Retention exceptions for financial and audit records require documented agency policy.",
              ],
              [
                "Private files and retention",
                "Documents are held in private storage. Production uploads require malware scanning before access. The agency must publish approved retention periods and contact details before launch.",
              ],
            ]
          : [
              [
                "How the service works",
                "TutorConnect PK coordinates introductions, demos and placements between independent tutors and guardians. The platform does not deliver lessons, employ tutors or guarantee placements or learning outcomes.",
              ],
              [
                "Transparent commission",
                "The default tutor commission is 50% of the agreed first-month fee, charged once after a confirmed start. No payment obligation arises from applying or attending a demo. Final terms, fee and policy version are presented for acceptance before placement.",
              ],
              [
                "Guardian and tutor responsibilities",
                "Guardians manage student details and confirmation. Tutors provide accurate qualifications and availability. Both parties should review proposed arrangements, report concerns and keep agency communications respectful.",
              ],
              [
                "Cancellations, replacements and disputes",
                "Submit a support case with the reason and desired outcome. Adjustments require documented review and independent authorization. Original financial entries remain traceable.",
              ],
              [
                "Verification and safeguarding",
                "Credential review is not a criminal background check or a safety guarantee. Report safety concerns through the prominent Safety support category. For immediate danger, contact appropriate local emergency services.",
              ],
            ]
        ).map(([title, text]) => (
          <section key={title}>
            <h2>{title}</h2>
            <p>{text}</p>
          </section>
        ))}
      </main>
      <PublicFooter />
    </>
  );
}
