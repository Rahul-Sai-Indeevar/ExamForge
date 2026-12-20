import type { Metadata } from "next";
import { LegalLink, LegalSection, LegalShell, issuesUrl } from "@/components/legal-shell";

export const metadata: Metadata = {
  title: "Privacy policy",
  description:
    "How ExamForge collects, uses, stores and shares your account, test, attempt and AI-processing data.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalShell
      eyebrow="Trust & privacy"
      title="Privacy policy"
      summary="ExamForge is a free beta for turning question papers and topic prompts into timed mock tests. This policy explains what data the service handles, why it is needed, when it is sent to AI or infrastructure providers, and how to contact us about it."
    >
      <LegalSection title="1. Who operates ExamForge">
        <p>
          ExamForge is an open-source project maintained by the ExamForge developer and hosted for
          this beta on free-tier infrastructure. You can inspect the source or contact us through
          the <LegalLink href={issuesUrl}>public GitHub issue tracker</LegalLink>. Please do not
          include passwords, reset links, private exam papers or other sensitive personal data in a
          public issue.
        </p>
      </LegalSection>

      <LegalSection title="2. Data we collect">
        <ul className="list-disc space-y-2 pl-5 marker:text-emerald-400/70">
          <li>
            <strong className="text-slate-300">Account data:</strong> email address, username,
            display name and profile statistics. Passwords are handled by Supabase Auth using
            industry-standard hashing; we never receive or store your plaintext password.
          </li>
          <li>
            <strong className="text-slate-300">Your content:</strong> uploaded PDFs, extracted
            questions, options, answer keys, explanations, figure assets, test metadata, tags and
            publication visibility.
          </li>
          <li>
            <strong className="text-slate-300">Attempt data:</strong> answers, scores, timings,
            section and topic results, ratings you submit, leaderboard entries and advisory
            integrity events (for example tab hidden, focus lost, paste or copy signals) recorded
            during an attempt.
          </li>
          <li>
            <strong className="text-slate-300">Safety data:</strong> reports you submit about public
            tests and actions taken on those reports.
          </li>
          <li>
            <strong className="text-slate-300">Operational telemetry:</strong> privacy-light funnel
            and error events (event name, optional user id, page path, technical error details),
            hashed rate-limit counters and server logs needed to run and debug the service.
          </li>
          <li>
            <strong className="text-slate-300">Device storage:</strong> your theme preference,
            dashboard sidebar size, and an on-device backup of in-progress attempt answers and
            review marks. These stay in your browser and are not sent anywhere until the normal
            save/submit flow runs.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="3. How we use it">
        <ul className="list-disc space-y-2 pl-5 marker:text-emerald-400/70">
          <li>Provide accounts, authentication, secure sessions and password reset.</li>
          <li>Parse PDFs, build review drafts, grade attempts and show results and analytics.</li>
          <li>Power public tests, search, recommendations, ratings and leaderboards.</li>
          <li>Run AI topic-to-test generation and disclose when a test is AI-generated.</li>
          <li>
            Protect the service and its users: rate limits, abuse detection, report triage,
            takedowns, debugging and aggregate product-usage metrics.
          </li>
          <li>Send essential service emails such as email confirmation and password reset.</li>
        </ul>
        <p>
          We do not sell personal data, and the current beta does not include advertising or
          third-party behavioural tracking.
        </p>
      </LegalSection>

      <LegalSection title="4. AI processing and free-tier disclosure">
        <p>
          PDF parsing, vision transcription and topic-to-test generation send the relevant document
          text, page images or prompts to Google Gemini. The beta currently uses the free Gemini
          tier, and Google may use inputs submitted through free-tier services to improve its
          products. Do not upload confidential, restricted or sensitive personal information, and
          only upload material you have the right to process and share.
        </p>
        <p>
          AI output can be wrong or incomplete. PDF imports always pass through human review before
          publishing, and AI-generated tests stay labelled. Published content can be reported by
          others and removed under our{" "}
          <a
            href="/content-policy"
            className="font-medium text-emerald-300 underline decoration-emerald-400/30 underline-offset-4 hover:text-emerald-200"
          >
            content policy
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="5. When data is public">
        <p>
          Private tests are visible only to you and the server. If you publish a test as unlisted or
          public, its title, description, questions, options, explanations, author username, tags,
          ratings, leaderboard entries and AI-generation label can be viewed by anyone with the link
          or on the public discover page. Unlisted and public tests require a content rights
          attestation. Never publish answer keys or exam papers you are not allowed to share.
        </p>
      </LegalSection>

      <LegalSection title="6. Service providers">
        <p>We rely on third-party providers to run the beta:</p>
        <ul className="list-disc space-y-2 pl-5 marker:text-emerald-400/70">
          <li>
            <strong className="text-slate-300">Supabase</strong> for authentication, Postgres
            database and private object storage.
          </li>
          <li>
            <strong className="text-slate-300">Vercel</strong> for application hosting and server
            functions.
          </li>
          <li>
            <strong className="text-slate-300">Cloudflare</strong> for scheduled queue-worker pings.
          </li>
          <li>
            <strong className="text-slate-300">Google Gemini</strong> for AI parsing, vision and
            generation.
          </li>
          <li>
            <strong className="text-slate-300">GitHub</strong> for source hosting and issue contact.
          </li>
        </ul>
        <p>
          These providers may process data in countries other than yours. We share only what is
          needed for each service to work.
        </p>
      </LegalSection>

      <LegalSection title="7. Cookies and local storage">
        <p>
          Authentication uses essential first-party cookies set by Supabase Auth so you can stay
          signed in. We also use browser local storage for theme, dashboard sidebar width, and the
          offline exam-answer backup described above. We do not use advertising cookies. Blocking
          essential cookies will prevent login, but clearing local storage only resets preferences
          or an on-device attempt backup.
        </p>
      </LegalSection>

      <LegalSection title="8. Retention and security">
        <p>
          Account, test and attempt data is kept while your account is active and for as long as
          needed to operate the beta, resolve disputes and maintain backups. Uploaded PDFs and
          figures live in private storage buckets and are accessed through server-side controls and
          short-lived signed URLs. Row Level Security and server-only credentials protect private
          data. No internet service is perfectly secure, so store only data you are comfortable
          processing under this beta policy.
        </p>
      </LegalSection>

      <LegalSection title="9. Your choices and rights">
        <p>
          Depending on where you live, you may have rights to access, correct, export or delete
          personal data, object to certain processing, or submit a complaint to a privacy regulator.
          Self-service account export and deletion are not shipped yet. To make a request, open a
          private channel with the maintainer via the{" "}
          <LegalLink href={issuesUrl}>GitHub repository</LegalLink> without posting sensitive
          details publicly, and we will arrange a secure follow-up. We aim to respond within 30
          days.
        </p>
        <p>
          You can update your profile or delete your own tests from the dashboard. Deleting a test
          hides and archives it and removes it from public discovery and leaderboards.
        </p>
      </LegalSection>

      <LegalSection title="10. Children">
        <p>
          ExamForge is not directed at children below the minimum digital-consent age in their
          country. If you are below that age, use the service only with a parent or guardian&apos;s
          consent. We will remove an account if we learn it was created without required consent.
        </p>
      </LegalSection>

      <LegalSection title="11. Changes to this policy">
        <p>
          This is a beta policy and may change as features, providers or legal requirements evolve.
          We will update the date at the top of this page when material changes are made and, for
          significant changes, provide notice in the app or by email where practical.
        </p>
      </LegalSection>
    </LegalShell>
  );
}
