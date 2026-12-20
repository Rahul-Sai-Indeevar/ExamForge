import type { Metadata } from "next";
import { LegalLink, LegalSection, LegalShell, issuesUrl } from "@/components/legal-shell";

export const metadata: Metadata = {
  title: "Content policy & takedown",
  description:
    "Content-rights rules, prohibited material, reporting and takedown process for tests published on ExamForge.",
  alternates: { canonical: "/content-policy" },
};

export default function ContentPolicyPage() {
  return (
    <LegalShell
      eyebrow="Rights & safety"
      title="Content policy & takedown"
      summary="ExamForge lets students import papers, generate practice tests and share them publicly. That only works when uploaded content is lawful to share and reported problems are easy to fix. This page explains what is allowed and how to report a test."
    >
      <LegalSection title="1. Upload only what you have the right to share">
        <p>Good examples include:</p>
        <ul className="list-disc space-y-2 pl-5 marker:text-emerald-400/70">
          <li>question papers, notes and mock tests you wrote yourself;</li>
          <li>material explicitly published as public domain or openly licensed;</li>
          <li>material you have permission from the copyright owner to redistribute;</li>
          <li>
            past or government exam papers whose terms permit non-commercial redistribution (check
            the source&apos;s rules first).
          </li>
        </ul>
        <p>Do not publish, without permission:</p>
        <ul className="list-disc space-y-2 pl-5 marker:text-emerald-400/70">
          <li>commercial coaching, textbook, or test-prep question banks and their answer keys;</li>
          <li>leaked, live, confidential or access-restricted exam material;</li>
          <li>other people&apos;s private notes, personal data or student records;</li>
          <li>content copied from another website, book or PDF that forbids redistribution.</li>
        </ul>
        <p>
          Private tests still must not contain illegal material or personal data that does not
          belong to you. Public and unlisted tests require an ownership/rights attestation before
          publishing.
        </p>
      </LegalSection>

      <LegalSection title="2. Prohibited content">
        <p>
          Regardless of ownership, do not upload or publish spam, malware, harassment, hateful or
          discriminatory content, sexual content involving minors, non-consensual intimate content,
          personal data of others, deceptive impersonation, or content that encourages self-harm,
          violence or illegal activity. Do not use tests to abuse or dox another person.
        </p>
      </LegalSection>

      <LegalSection title="3. AI-generated tests and mistakes">
        <p>
          AI-generated tests are clearly labelled and remain drafts until a human publishes them. AI
          can produce wrong answers, outdated facts or questions that resemble existing material by
          coincidence. The publishing user is responsible for reviewing accuracy and rights before
          publishing. Use the test report button for a wrong answer key so the owner can fix it or a
          moderator can review it.
        </p>
      </LegalSection>

      <LegalSection title="4. How to report a public test">
        <ol className="list-decimal space-y-2 pl-5 marker:text-emerald-400/70">
          <li>
            Open the public test page and choose <strong className="text-slate-300">Report</strong>{" "}
            after signing in. Pick the closest reason (copyright, wrong answers, spam, inappropriate
            or other) and add enough detail to help review, such as the source URL or which answer
            key is wrong.
          </li>
          <li>
            Reports create a private item in the moderation queue. The test owner does not see who
            reported the test; the reporter and moderator can see the report details.
          </li>
          <li>
            For urgent legal/copyright requests or if the report button is unavailable, contact us
            via the <LegalLink href={issuesUrl}>public GitHub issue tracker</LegalLink> asking for a
            private follow-up. Do not post confidential documents, personal data or full copyrighted
            works in a public issue. We can request the specific details needed after contact.
          </li>
        </ol>
        <p>
          Helpful details for a copyright report: the test URL, the original work or source you own,
          an explanation of why the use is not authorised, and your relationship to the
          rights-holder.
        </p>
      </LegalSection>

      <LegalSection title="5. Moderation and takedown process">
        <ol className="list-decimal space-y-2 pl-5 marker:text-emerald-400/70">
          <li>
            Moderators triage open reports in the protected admin ops page, mark items for review
            and evaluate the report against this policy and applicable law.
          </li>
          <li>
            If a report is upheld, the test can be unpublished, archived or soft-deleted so it no
            longer appears in discovery, public pages, recommendations or leaderboards. Related open
            reports are resolved together.
          </li>
          <li>
            Where contact details are available, we aim to tell the test owner what changed and what
            options they have. Minor mistakes can be fixed by publishing a corrected version.
          </li>
          <li>
            Repeated or serious infringement can lead to suspension of publishing or account access
            and reports to appropriate authorities where required.
          </li>
        </ol>
        <p>
          We process reports as promptly as we can for a free beta project, but we do not promise a
          fixed response deadline. Good-faith reports and good-faith fixes are welcome; abusive
          reporting may be rate-limited or ignored.
        </p>
      </LegalSection>

      <LegalSection title="6. Counter-notice and mistakes">
        <p>
          If your test was removed in error, you can contact us with the test link or title and a
          brief explanation of why you have the right to share it. If the content was restored after
          a mistake, please keep any required licence evidence for your records. Do not re-publish
          removed material while a report is open.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
