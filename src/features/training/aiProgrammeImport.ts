import { EXERCISES } from '../../data/training';
import { extractJson } from '../../engines/aiParse';
import { parseProgrammeImport, type ImportedProgrammeDraft } from '../../engines/workoutImport';
import { generate } from '../../lib/gemini';
import { imageForAi } from '../../lib/images';

const CATALOG = EXERCISES.map((e) => `${e.id}: ${e.name} (${e.equipment})`).join('\n');

/**
 * Read 1–5 workout screenshots (e.g. WhatsApp/app screenshots) using the user's BYOK Gemini key
 * and return an editable multi-day custom routine mapped to bundled library exercises.
 */
export async function importProgrammeFromScreenshots(files: readonly Blob[]): Promise<ImportedProgrammeDraft> {
  const picked = files.slice(0, 5);
  if (picked.length === 0) throw new Error('Choose at least one workout screenshot.');
  const images = await Promise.all(picked.map((f) => imageForAi(f)));
  const text = await generate({
    json: true,
    images,
    prompt: `You are reading ${images.length} screenshot(s) of gym or home workout plan(s).
Turn them into a clean, structured multi-day workout programme in JSON ONLY (no markdown, no extra text), with this exact shape:
{
  "name": "short descriptive programme title",
  "summary": "1-sentence summary",
  "sessionMinutes": 45,
  "days": [
    {
      "name": "Day 1",
      "focus": "e.g. Glutes, quads & pull",
      "exercises": [
        {
          "exerciseId": "matching id from the catalog below, or empty string if none fits",
          "name": "exercise name as written in the screenshot",
          "sets": 3,
          "repMin": 10,
          "repMax": 12,
          "restSec": 75,
          "group": "optional superset letter like A",
          "note": "optional short tempo or form note shown in screenshot"
        }
      ]
    }
  ]
}
Rules:
- Each distinct workout screenshot usually represents one training day (preserve their order).
- Prefer matching "exerciseId" from this catalog whenever the movement is the same or very close:
${CATALOG}
- If sets or reps aren't clearly shown, default to 3 sets of 10–12 reps (or 30–45 for timed holds like plank).
- If the image(s) do not contain a workout, return {"error": "No workout found in those images."}.`,
  });
  return parseProgrammeImport(extractJson(text), EXERCISES);
}
