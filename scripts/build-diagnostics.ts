import { stripVTControlCharacters } from "node:util";

const missingBuildCacheNotice =
  "⚠ No build cache found. Please configure build caching for faster rebuilds. Read more: https://nextjs.org/docs/messages/no-cache";

// Next can report warnings on either stream while exiting successfully.
export function hasBuildDiagnostics(output: string) {
  return stripVTControlCharacters(output)
    .split(/\r?\n/)
    .some((line) => {
      // A fresh CI runner can compile successfully without a saved cache.
      if (line.trim() === missingBuildCacheNotice) return false;
      return /⚠|\b(?:warn|\w*warnings?|\w*errors?)\b/i.test(line);
    });
}
