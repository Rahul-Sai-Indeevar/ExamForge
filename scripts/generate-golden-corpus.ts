import { resolve } from "node:path";
import { buildCorpusDefinitions, corpusStats, generateGoldenCorpus } from "./golden-corpus";

async function main() {
  const outputDirectory = resolve(process.argv[2] ?? "eval/golden-corpus");
  const definitions = buildCorpusDefinitions();
  const results = await generateGoldenCorpus(outputDirectory, definitions);
  const stats = corpusStats(definitions);
  const totalBytes = results.reduce((sum, result) => sum + result.bytes, 0);

  console.log(
    JSON.stringify(
      {
        outputDirectory,
        pdfs: stats.pdfs,
        questions: stats.questions,
        byCategory: stats.byCategory,
        totalBytes,
      },
      null,
      2,
    ),
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
