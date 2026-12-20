import type { Metadata } from "next";
import { LegalLink, LegalSection, LegalShell, issuesUrl } from "@/components/legal-shell";

export const metadata: Metadata = {
  title: "Terms of service",
  description:
    "Terms for using ExamForge to import question papers, generate tests, take timed attempts, publish public tests and appear on leaderboards.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalShell
      eyebrow="Using ExamForge"
      title="Terms of service"
      summary="These beta terms describe the rules for creating an account, uploading or generating tests, attempting exams and sharing content on ExamForge. By using the service you agree to these terms and the privacy policy."
    >
      <LegalSection title="1. Beta service">
        <p>
          ExamForge is a free, early beta provided on an as-is and as-available basis. Features,
          limits and free-tier infrastructure may change, be interrupted, or be discontinued, and
          trial allowances may be adjusted to protect the service. Nothing on ExamForge is a
          guarantee of exam results, accuracy or availability.
        </p>
      </LegalSection>

      <LegalSection title="2. Accounts">
        <ul className="list-disc space-y-2 pl-5 marker:text-emerald-400/70">
          <li>You must provide a valid email address and keep your login credentials secure.</li>
          <li>One account should not be shared to evade limits, quotas or moderation actions.</li>
          <li>
            You are responsible for activity under your account and for notifying us promptly of
            misuse.
          </li>
          <li>
            Use only the account and identity that belong to you; do not impersonate another person
            on leaderboards, profiles or public tests.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Your content and rights">
        <p>
          You keep ownership of the question papers, questions, tests and other content you upload
          or create. You grant ExamForge a non-exclusive licence to host, store, process, display
          and distribute that content only as needed to run the service, including presenting
          unlisted or public tests and leaderboards. You can stop the licence for public display by
          deleting or hiding the test, subject to backups and legal retention.
        </p>
        <p>
          When you publish a test as unlisted or public, you must confirm that you have the right to
          share it. You may share your own notes, public-domain material, or material you are
          licensed or otherwise permitted to distribute. Read the full{" "}
          <a
            href="/content-policy"
            className="font-medium text-emerald-300 underline decoration-emerald-400/30 underline-offset-4 hover:text-emerald-200"
          >
            content policy
          </a>{" "}
          for examples and our takedown process.
        </p>
      </LegalSection>

      <LegalSection title="4. AI features and exam quality">
        <p>
          ExamForge can use Google Gemini to parse PDFs, transcribe vision content and generate
          tests from a topic prompt. AI output can contain errors, omissions or invented answers,
          and free-tier AI providers may use inputs to improve their products. You must review
          imported or generated questions and answer keys before publishing. AI-generated tests are
          labelled as such and you must not remove or misrepresent that labelling.
        </p>
        <p>
          Test owners are responsible for the accuracy of their tests. If you find a wrong answer
          key, use the report button on the test page so the owner or a moderator can review it.
        </p>
      </LegalSection>

      <LegalSection title="5. Acceptable use">
        <p>You may not use ExamForge to:</p>
        <ul className="list-disc space-y-2 pl-5 marker:text-emerald-400/70">
          <li>upload or share content you do not have the right to share;</li>
          <li>
            post spam, malware, harassment, hateful, sexually exploitative, illegal or deceptive
            content;
          </li>
          <li>publish private personal data or answer keys from restricted live exams;</li>
          <li>
            submit others&apos; attempts as your own, manipulate leaderboards, or script
            ratings/reports;
          </li>
          <li>
            probe, overload, scrape or bypass rate limits, access controls, RLS or security
            measures;
          </li>
          <li>
            use the service in a way that violates applicable law or third-party platform rules.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="6. Public tests, ratings and leaderboards">
        <p>
          Public tests, ratings and leaderboard entries are visible to other users. You can rate
          other users&apos; public tests but cannot rate your own test, and we may remove fake
          ratings, re-rank or reset affected boards, or hide a test if it is reported or violates
          these terms. Unlisted tests are accessible to anyone with the link.
        </p>
      </LegalSection>

      <LegalSection title="7. Moderation and takedowns">
        <p>
          We may review reports, unpublish, archive or delete tests, suspend features or accounts,
          and preserve relevant logs to investigate abuse, security incidents or rights complaints.
          We aim to act proportionately and promptly, but we are not obligated to monitor all
          content. See the{" "}
          <a
            href="/content-policy"
            className="font-medium text-emerald-300 underline decoration-emerald-400/30 underline-offset-4 hover:text-emerald-200"
          >
            content policy
          </a>{" "}
          for how to report infringement or other problems.
        </p>
      </LegalSection>

      <LegalSection title="8. Integrations and third-party services">
        <p>
          The service depends on Supabase, Vercel, Cloudflare and Google Gemini. Their services may
          have their own terms and availability limits. We are not responsible for outages or acts
          of third-party providers, or for content on external links such as GitHub.
        </p>
      </LegalSection>

      <LegalSection title="9. Disclaimers and limitation of liability">
        <p>
          ExamForge is a study and mock-test tool, not an exam authority, credentialing body,
          certified proctoring service or professional advice. The service is provided without
          warranties of any kind to the maximum extent permitted by law. Integrity flags are
          advisory browser signals and cannot prove cheating or prevent screenshots, second devices
          or other bypasses.
        </p>
        <p>
          To the maximum extent permitted by law, the maintainer will not be liable for indirect,
          incidental or consequential losses, lost data, lost marks, or loss of opportunity arising
          from use of the free beta. Because the beta is free, the total aggregate liability is
          limited to the amount you paid to use it (currently zero). Some jurisdictions do not allow
          certain exclusions, so parts of this section may not apply to you.
        </p>
      </LegalSection>

      <LegalSection title="10. Termination">
        <p>
          You can stop using ExamForge at any time and ask us to delete your account. We may suspend
          or terminate access if these terms are violated or if needed to protect the service, other
          users or legal compliance. Provisions that by their nature should survive termination,
          such as content licences for content already acted on, disclaimers and liability limits,
          will survive.
        </p>
      </LegalSection>

      <LegalSection title="11. Changes and governing terms">
        <p>
          We may update these terms for bug fixes, new features, security or legal reasons and will
          revise the date above. Continued use after an update means you accept the revised terms.
          These terms are governed by the laws applicable to the operator of ExamForge, without
          regard to conflict-of-law principles, and any mandatory consumer rights in your country
          still apply.
        </p>
      </LegalSection>

      <LegalSection title="12. Contact">
        <p>
          Questions about these terms or the beta can be raised through the{" "}
          <LegalLink href={issuesUrl}>ExamForge GitHub repository</LegalLink>. Please keep
          confidential account or rights details out of public issues; we will arrange a private
          channel if needed.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
