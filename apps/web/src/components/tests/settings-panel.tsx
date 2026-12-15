"use client";

import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import type { EditorSettings } from "@/lib/test-schema";

interface SettingsPanelProps {
  settings: EditorSettings;
  onChange: (patch: Partial<EditorSettings>) => void;
}

export function SettingsPanel({ settings, onChange }: SettingsPanelProps) {
  return (
    <section className="card-surface rounded-xl p-4 sm:p-5">
      <h2 className="text-sm font-semibold text-slate-100">Exam settings</h2>
      <p className="mt-1 text-xs text-slate-500">
        These apply to the whole test. Per-question negative marks override the default. Set a
        duration on every used section to enable section timers; leave section durations empty for
        one overall timer.
      </p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Duration (minutes)" htmlFor="setting-duration">
          <Input
            id="setting-duration"
            type="number"
            min={1}
            max={600}
            value={settings.durationMinutes}
            onChange={(event) => onChange({ durationMinutes: Number(event.target.value) || 1 })}
          />
        </Field>

        <Field
          label="Attempts allowed"
          htmlFor="setting-attempts"
          hint="Leave empty for unlimited retakes."
        >
          <Input
            id="setting-attempts"
            type="number"
            min={1}
            max={100}
            value={settings.attemptsAllowed ?? ""}
            onChange={(event) =>
              onChange({
                attemptsAllowed: event.target.value === "" ? null : Number(event.target.value),
              })
            }
            placeholder="Unlimited"
          />
        </Field>

        <Field label="Pass percentage" htmlFor="setting-pass">
          <Input
            id="setting-pass"
            type="number"
            min={0}
            max={100}
            value={settings.passPercentage}
            onChange={(event) => onChange({ passPercentage: Number(event.target.value) || 0 })}
          />
        </Field>

        <Field label="Reveal answers" htmlFor="setting-reveal">
          <Select
            id="setting-reveal"
            value={settings.revealAnswers}
            onChange={(event) =>
              onChange({
                revealAnswers: event.target.value as EditorSettings["revealAnswers"],
              })
            }
          >
            <option value="immediately">After submission</option>
            <option value="after_deadline">After the deadline</option>
            <option value="never">Never</option>
          </Select>
        </Field>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        <Checkbox
          label="Negative marking"
          description={
            settings.negativeMarking
              ? `Deduct ${settings.negativeMarksPerWrong} per wrong answer by default`
              : "No marks are deducted for wrong answers"
          }
          checked={settings.negativeMarking}
          onChange={(event) => onChange({ negativeMarking: event.target.checked })}
        />

        {settings.negativeMarking ? (
          <Field label="Default deduction per wrong answer" htmlFor="setting-negative">
            <Input
              id="setting-negative"
              type="number"
              min={0}
              step={0.25}
              value={settings.negativeMarksPerWrong}
              onChange={(event) =>
                onChange({ negativeMarksPerWrong: Number(event.target.value) || 0 })
              }
            />
          </Field>
        ) : null}

        <Checkbox
          label="Shuffle questions"
          description="Randomise order for every attempt"
          checked={settings.shuffleQuestions}
          onChange={(event) => onChange({ shuffleQuestions: event.target.checked })}
        />

        <Checkbox
          label="Shuffle options"
          description="Keep labels attached to their text"
          checked={settings.shuffleOptions}
          onChange={(event) => onChange({ shuffleOptions: event.target.checked })}
        />

        <Checkbox
          label="Allow review before submit"
          description="Show the question palette and navigation"
          checked={settings.allowReviewBeforeSubmit}
          onChange={(event) => onChange({ allowReviewBeforeSubmit: event.target.checked })}
        />

        <Checkbox
          label="Show timer"
          description="Countdown visible during the attempt"
          checked={settings.showTimer}
          onChange={(event) => onChange({ showTimer: event.target.checked })}
        />

        <Checkbox
          label="Sections enabled"
          description="Group questions into sections. A duration on every used section enables section timers."
          checked={settings.sectionsEnabled}
          onChange={(event) => onChange({ sectionsEnabled: event.target.checked })}
        />
      </div>
    </section>
  );
}
