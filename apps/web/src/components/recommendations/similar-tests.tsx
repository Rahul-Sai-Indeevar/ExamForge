import Link from "next/link";
import { ArrowRight, Clock, Compass, FileText, Sparkles, Star, Users } from "lucide-react";
import { AiGeneratedBadge } from "@/components/ai-generated-badge";
import { Badge } from "@/components/ui/form";
import { formatMinutes } from "@/lib/format";
import type { SimilarTestCard } from "@/lib/recommendations/types";

export function SimilarTests({
  tests,
  seedTitle,
  heading = "Recommended next",
  context = "attempted",
}: {
  tests: SimilarTestCard[];
  seedTitle: string;
  heading?: string;
  context?: "attempted" | "browsing";
}) {
  if (tests.length === 0) return null;

  return (
    <section className="card-surface rounded-xl p-4 sm:p-5" data-testid="similar-tests">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Compass className="size-4 text-emerald-300" aria-hidden />
            {heading}
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Similar public tests based on topics, exam and subject, with popularity and ratings.
          </p>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-white/8 bg-white/[0.03] px-2.5 py-1 text-[10px] text-slate-500">
          <Sparkles className="size-3 text-amber-300" aria-hidden />
          {context === "attempted" ? "Because you attempted " : "Related to "}
          {seedTitle}
        </span>
      </div>

      <div className="mt-4 grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {tests.map((test) => (
          <article
            key={test.id}
            data-testid="similar-test-card"
            className="card-surface card-lift spotlight-card group rounded-xl p-3"
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {test.aiGenerated ? <AiGeneratedBadge /> : null}
              {test.examType ? <Badge tone="sky">{test.examType}</Badge> : null}
              {test.subject ? <Badge>{test.subject}</Badge> : null}
              <Badge tone="amber">{test.difficulty}</Badge>
            </div>

            <Link
              href={`/t/${test.slug}`}
              className="mt-2 line-clamp-2 block text-sm font-semibold text-slate-100 transition hover:text-white"
            >
              {test.title}
            </Link>

            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {test.reasons.map((reason) => (
                <span
                  key={reason}
                  className="rounded-full border border-emerald-400/15 bg-emerald-400/[0.06] px-2 py-0.5 text-[10px] text-emerald-200"
                >
                  {reason}
                </span>
              ))}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-1.5 text-[10px] text-slate-500">
              <span className="inline-flex items-center gap-1">
                <FileText className="size-3" aria-hidden /> {test.questionCount} Q
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="size-3" aria-hidden /> {formatMinutes(test.durationMinutes)}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="size-3" aria-hidden /> {test.participantCount}
              </span>
            </div>

            <div className="mt-2 flex items-center justify-between border-t border-white/6 pt-2">
              <span className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                {test.ratingAverage === null ? (
                  "No ratings yet"
                ) : (
                  <>
                    <Star className="size-3 fill-amber-300 text-amber-300" aria-hidden />
                    {test.ratingAverage.toFixed(1)} ({test.ratingCount})
                  </>
                )}
              </span>
              <Link
                href={`/t/${test.slug}`}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 transition hover:text-emerald-200"
              >
                Open{" "}
                <ArrowRight className="size-3 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
