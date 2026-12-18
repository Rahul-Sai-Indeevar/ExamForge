import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, FilePlus2, Lock } from "lucide-react";
import { AiGeneratedBadge } from "@/components/ai-generated-badge";
import { TestEditor } from "@/components/tests/test-editor";
import { Badge, statusTone } from "@/components/ui/form";
import { signQuestionImagePaths } from "@/lib/assets";
import { requireUser } from "@/lib/auth";
import { toEditorInput } from "@/lib/tests/editor-data";
import { cloneDraftAction } from "@/lib/tests/actions";
import { getEditableTestData } from "@/lib/tests/queries";

export const metadata: Metadata = {
  title: "Edit test",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default async function EditTestPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ imported?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const user = await requireUser();
  const data = await getEditableTestData(id, user.id);

  if (!data) notFound();

  if (!data.draft) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <Link
          href={`/dashboard/tests/${id}`}
          className="inline-flex items-center gap-1.5 text-xs text-slate-400 transition hover:text-slate-200"
        >
          <ArrowLeft className="size-3.5" /> Back to test
        </Link>

        <div className="card-surface rounded-xl p-6">
          <div className="flex items-center gap-2">
            <Lock className="size-4 text-emerald-300" />
            <h1 className="text-xl font-semibold text-slate-50">This version is published</h1>
          </div>
          <p className="mt-2 text-sm text-slate-400">
            Published versions are immutable so past attempts stay reproducible. Create a new draft
            version to make changes; the live version stays available while you edit.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Badge tone={statusTone(data.test.status)}>{data.test.status}</Badge>
            {data.test.aiGenerated ? <AiGeneratedBadge /> : null}
            {data.published ? <Badge tone="emerald">Live v{data.published.version}</Badge> : null}
          </div>

          <form action={cloneDraftAction.bind(null, id)} className="mt-6">
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-400 px-4 py-2.5 text-sm font-semibold text-emerald-950 transition hover:bg-emerald-300"
            >
              <FilePlus2 className="size-4" /> Create new draft version
            </button>
          </form>
        </div>
      </div>
    );
  }

  const initial = toEditorInput(data.test, data.sections, data.questions);
  const assetUrls = await signQuestionImagePaths(
    data.questions.map((question) => question.imageUrl),
  );

  return (
    <TestEditor
      testId={id}
      initial={initial}
      meta={{
        slug: data.test.slug,
        status: data.test.status,
        draftVersion: data.draft.version,
        publishedVersion: data.published?.version ?? null,
        importWarnings: data.importWarnings,
        importMeta: data.importMeta,
        aiGenerated: data.test.aiGenerated,
        aiMetadata: data.test.aiGenerationMeta ?? null,
        assetUrls,
        imported:
          query.imported === "1" || data.importWarnings.length > 0 || data.importMeta !== null,
      }}
    />
  );
}
