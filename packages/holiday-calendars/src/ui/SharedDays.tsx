/**
 * The panel's part about the list the apps choose from (`shared-days.ts`).
 *
 * It says whether the days in the preview are in that list, and adds them when
 * somebody asks. A German state is in no app's list until this is pressed; so
 * is a year this add-on learned after it was installed.
 */
import { useEffect, useState } from "react";

import type { DaySet, ResolvedDay } from "../daysets.ts";
import { useT } from "../i18n/t.ts";
import { addDays, findList, hostApi, missingFrom, type HostApi } from "../shared-days.ts";
import { Button, Note, Panel, PanelTitle } from "./atoms.tsx";

/** What is known of the list for the area and year on the screen. */
export interface ListState {
  /** How many of the days on the screen it has not got. */
  readonly missing: number;
  readonly mayAdd: boolean;
}

export function SharedDays({ set, days, api = hostApi() }: { set: DaySet; days: readonly ResolvedDay[]; api?: HostApi | null }) {
  // Each answer is kept with the days it is about: one that comes late, or a
  // fault of the area looked at before, is never shown beside other days.
  const [known, setKnown] = useState<{ days: readonly ResolvedDay[]; list: ListState } | null>(null);
  const [failed, setFailed] = useState<readonly ResolvedDay[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [turn, setTurn] = useState(0);

  useEffect(() => {
    if (api === null) return;
    let here = true;
    const look = async (): Promise<void> => {
      const list = await findList(api);
      const missing = list === null ? null : await missingFrom(api, list, set, days);
      if (here) setKnown(list === null || missing === null ? null : { days, list: { missing: missing.length, mayAdd: list.mayAdd } });
    };
    // No list to be read is no fault of the panel's: it says nothing of one.
    look().catch(() => {
      if (here) setKnown(null);
    });
    return () => {
      here = false;
    };
  }, [api, set, days, turn]);

  const add = async (): Promise<void> => {
    if (api === null || busy) return;
    setBusy(true);
    setFailed(null);
    try {
      const list = await findList(api);
      if (list === null) throw new Error("the list is gone");
      // Asked again right before: somebody else may have added them since.
      await addDays(api, list, set, await missingFrom(api, list, set, days));
    } catch {
      setFailed(days);
    } finally {
      setBusy(false);
      setTurn((times) => times + 1);
    }
  };

  if (known === null || known.days !== days) return null;
  return <SharedDaysView list={known.list} busy={busy} failed={failed === days} onAdd={() => void add()} />;
}

/** What is said of it, apart from the asking. */
export function SharedDaysView({ list, busy, failed, onAdd }: { list: ListState; busy: boolean; failed: boolean; onAdd: () => void }) {
  const t = useT();
  return (
    <Panel>
      <PanelTitle>{t("addon.holiday-calendars.shared.title")}</PanelTitle>
      <Note style={{ marginBlockStart: 6 }}>{t("addon.holiday-calendars.shared.note")}</Note>
      <Note style={{ marginBlockStart: 8, color: "var(--fg)" }}>
        {list.missing === 0 ? t("addon.holiday-calendars.shared.has") : t("addon.holiday-calendars.shared.missing", { count: list.missing })}
      </Note>
      {failed && list.missing > 0 && (
        <Note style={{ color: "var(--danger)", marginBlockStart: 5 }}>{t("addon.holiday-calendars.shared.failed")}</Note>
      )}
      {list.missing > 0 &&
        (list.mayAdd ? (
          <div style={{ marginBlockStart: 10 }}>
            <Button variant="ghost" disabled={busy} onClick={onAdd}>
              {t(busy ? "addon.holiday-calendars.shared.adding" : "addon.holiday-calendars.shared.add")}
            </Button>
          </div>
        ) : (
          <Note style={{ marginBlockStart: 5 }}>{t("addon.holiday-calendars.shared.cannot")}</Note>
        ))}
    </Panel>
  );
}
