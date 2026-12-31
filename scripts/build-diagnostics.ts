import { stripVTControlCharacters } from "node:util";

// Next can report warnings on either stream while exiting successfully.
export function hasBuildDiagnostics(output: string) {
  return /⚠|\b(?:warn|\w*warnings?|\w*errors?)\b/i.test(
    stripVTControlCharacters(output),
  );
}
