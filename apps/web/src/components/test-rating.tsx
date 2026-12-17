"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Star } from "lucide-react";
import { rateTestAction } from "@/lib/ratings/actions";
import type { RatingState, TestRatingSummary } from "@/lib/ratings/types";

const initialState: RatingState = {};

function Stars({ value, size = "size-4" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-hidden>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${size} ${star <= Math.round(value) ? "fill-amber-300 text-amber-300" : "text-slate-600"}`}
        />
      ))}
    </span>
  );
}

export function TestRating({
  testId,
  summary,
  canRate,
  signedIn,
  loginHref,
}: {
  testId: string;
  summary: TestRatingSummary;
  canRate: boolean;
  signedIn: boolean;
  loginHref: string;
}) {
  const [state, formAction, pending] = useActionState(
    rateTestAction.bind(null, testId),
    initialState,
  );
  const averageLabel = summary.average === null ? "No ratings yet" : summary.average.toFixed(1);

  return (
    <section
      className="card-surface mt-4 rounded-xl p-4 sm:px-5"
      data-testid="test-rating"
      aria-label="Community rating"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">Community rating</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {summary.average === null ? (
              <span className="text-xs text-slate-500">No ratings yet</span>
            ) : (
              <>
                <Stars value={summary.average} />
                <span className="text-sm font-semibold text-amber-200">{averageLabel}/5</span>
                <span className="text-xs text-slate-500">
                  {summary.count} rating{summary.count === 1 ? "" : "s"}
                </span>
              </>
            )}
          </div>
        </div>

        {canRate ? (
          <form action={formAction} className="flex flex-wrap items-center gap-2">
            <fieldset className="flex items-center gap-0.5">
              <legend className="sr-only">Your rating</legend>
              {[1, 2, 3, 4, 5].map((value) => (
                <label
                  key={value}
                  className="group cursor-pointer"
                  data-testid={`rating-star-${value}`}
                >
                  <input
                    type="radio"
                    name="rating"
                    value={value}
                    defaultChecked={summary.currentUserRating === value}
                    required
                    className="peer sr-only"
                  />
                  <span className="sr-only">
                    {value} star{value === 1 ? "" : "s"}
                  </span>
                  <Star className="size-6 text-slate-600 transition group-hover:text-amber-200 peer-checked:fill-amber-300 peer-checked:text-amber-300" />
                </label>
              ))}
            </fieldset>
            <button
              type="submit"
              disabled={pending}
              data-testid="save-rating"
              className="inline-flex h-9 items-center rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/15 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {pending ? "Saving..." : summary.currentUserRating ? "Update rating" : "Save rating"}
            </button>
          </form>
        ) : (
          <p className="text-xs text-slate-500">
            {signedIn ? (
              "The test owner cannot rate this test."
            ) : (
              <>
                <Link href={loginHref} className="text-emerald-300 hover:text-emerald-200">
                  Log in
                </Link>{" "}
                to rate this test.
              </>
            )}
          </p>
        )}
      </div>

      {state.error ? <p className="mt-2 text-xs text-red-300">{state.error}</p> : null}
      {state.success ? (
        <p className="mt-2 text-xs text-emerald-300" data-testid="rating-saved">
          {state.success}
        </p>
      ) : null}
    </section>
  );
}
