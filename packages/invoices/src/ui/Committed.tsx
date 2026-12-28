import { useState } from 'react';

import { inputStyle } from './atoms.tsx';

/**
 * A text field that commits when it is left, not on every key: a first
 * number typed as "1", then "15", must not be judged at "1".
 */
export function Committed({
  value,
  onCommit,
  inputMode,
}: {
  value: string;
  onCommit: (typed: string) => boolean;
  inputMode?: 'numeric' | 'decimal';
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input
      style={inputStyle}
      inputMode={inputMode}
      value={draft ?? value}
      onChange={(event) => {
        setDraft(event.target.value);
      }}
      onBlur={() => {
        if (draft === null) return;
        // A value the rule cannot use is not saved; the field goes back to the
        // saved one and the note under it says why.
        onCommit(draft.trim());
        setDraft(null);
      }}
    />
  );
}
