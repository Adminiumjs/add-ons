// @vitest-environment happy-dom
/**
 * The words through the host: when the runtime hands a translator over, the
 * screen says the word it answers with (a word a person changed, or one in a
 * language this bundle never shipped), and fills the placeholders in itself,
 * so a number is still written by this add-on's own seam. With no host it
 * reads its own bundle, as before.
 */
import { cleanup, render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";

import { importCanvaStrings } from "./strings.ts";
import { t } from "./t.ts";
import { useAddOnT } from "./useT.ts";

const RUNTIME = "__ADMINIUM_ADD_ON_RUNTIME__";
const PREFIX = "addon.import-canva.";

type Bundles = Record<string, Record<string, string>>;

/** A host that speaks one language and has the words a person changed, keyed without the prefix. */
function host(speaking: string, edits: Record<string, string>) {
  const asked: { addOnKey: string; bundles: Bundles; args: unknown[] } = { addOnKey: "", bundles: {}, args: [] };
  const app = {
    registerMessages: (addOnKey: string, bundles: Bundles) => {
      asked.addOnKey = addOnKey;
      asked.bundles = bundles;
      return (key: string, fallback: string, args?: Record<string, unknown>) => {
        asked.args.push(args);
        const word = edits[key] ?? bundles[speaking]?.[key] ?? fallback;
        return word.replace(/\{(\w+)\}/g, (whole, name: string) => (args !== undefined && name in args ? String(args[name]) : whole));
      };
    },
  };
  (globalThis as Record<string, unknown>)[RUNTIME] = { react: {}, jsx: {}, host: { app } };
  return asked;
}

function Said({ k, params }: { k: string; params?: Record<string, string | number> }) {
  const t = useAddOnT();
  return <p>{t(k.slice(PREFIX.length) as Parameters<typeof t>[0], params)}</p>;
}

const said = (k: string, params?: Record<string, string | number>): string =>
  renderToStaticMarkup(<Said k={k} params={params} />).slice(3, -4);

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("lang");
  delete (globalThis as Record<string, unknown>)[RUNTIME];
});

describe("the words, through the host", () => {
  it("hands the host every language this add-on ships, under its own key and without the prefix", () => {
    const asked = host("en-US", {});
    said("addon.import-canva.set.account");
    expect(asked.addOnKey).toBe("import-canva");
    expect(Object.keys(asked.bundles).sort()).toEqual(Object.keys(importCanvaStrings).sort());
    const english = Object.keys(asked.bundles["en-US"]!);
    expect(english.length).toBe(Object.keys(importCanvaStrings["en-US"]).length);
    expect(english.some((key) => key.startsWith(PREFIX))).toBe(false);
  });

  it("says the word a person changed, in a language this bundle never shipped", () => {
    host("sw-KE", { ["addon.import-canva.set.account".slice(PREFIX.length)]: "Neno jipya" });
    expect(said("addon.import-canva.set.account")).toBe("Neno jipya");
  });

  it("fills a placeholder itself: the host is handed the placeholder back, never the number", () => {
    const asked = host("en-US", { ["addon.import-canva.check.pages".slice(PREFIX.length)]: "Edited: {pages}" });
    expect(said("addon.import-canva.check.pages", { pages: 1234 })).toBe("Edited: 1,234");
    expect(asked.args).toContainEqual({ pages: "{pages}", sides: "{sides}" });
  });

  it("reads its own bundle when no host hands a translator over", () => {
    expect(said("addon.import-canva.set.account")).toBe("Account");
  });

  it("answers the same way outside React, where the tile's label is read", () => {
    host("sw-KE", { "set.account": "Akaunti" });
    expect(t("set.account")).toBe("Akaunti");
    delete (globalThis as Record<string, unknown>)[RUNTIME];
    expect(t("set.account")).toBe("Account");
  });
});

describe("the words, in the language the reader reads", () => {
  const german = importCanvaStrings["de-DE"]["addon.import-canva.set.account" as keyof (typeof importCanvaStrings)["de-DE"]];

  const shown = (): string => {
    document.documentElement.setAttribute("lang", "de-DE");
    return render(<Said k={"addon.import-canva.set.account"} />).container.textContent ?? "";
  };

  it("hands the host the word this bundle says as the fallback, so a host that lost the words says it", () => {
    // An Adminium before 0.3.99 drops an add-on's words when it rebuilds its own, and answers with the fallback.
    (globalThis as Record<string, unknown>)[RUNTIME] = { host: { app: { registerMessages: () => (_key: string, fallback: string) => fallback } } };
    expect(german).not.toBe(importCanvaStrings["en-US"]["addon.import-canva.set.account" as keyof (typeof importCanvaStrings)["en-US"]]);
    expect(shown()).toBe(german);
  });

  it("says the word a person changed in that language", () => {
    host("de-DE", { ["addon.import-canva.set.account".slice(PREFIX.length)]: "Geändert" });
    expect(shown()).toBe("Geändert");
  });
});

describe("a language the server added, near one this bundle translates", () => {
  const german = importCanvaStrings["de-DE"]["addon.import-canva.set.account" as keyof (typeof importCanvaStrings)["de-DE"]];

  /** A host speaking `de-CH`, which it added: no word of its own for the key, so its translator answers with the English. */
  function swissHost(edits: Record<string, string>): void {
    const app = {
      registerMessages: (_addOnKey: string, bundles: Bundles) => (key: string, fallback: string) =>
        edits[key] ?? bundles["en-US"]?.[key] ?? fallback,
    };
    (globalThis as Record<string, unknown>)[RUNTIME] = { react: {}, jsx: {}, host: { app } };
  }

  const shownIn = (lang: string): string => {
    document.documentElement.setAttribute("lang", lang);
    return render(<Said k={"addon.import-canva.set.account"} />).container.textContent ?? "";
  };

  it("says the German this bundle ships, not the English the host falls back to", () => {
    swissHost({});
    expect(shownIn("de-CH")).toBe(german);
  });

  it("still says a word a person changed for that language", () => {
    swissHost({ ["addon.import-canva.set.account".slice(PREFIX.length)]: "Geändert" });
    expect(shownIn("de-CH")).toBe("Geändert");
  });

  it("says the English the host has for a language this bundle does not come near", () => {
    swissHost({});
    expect(shownIn("sw-KE")).toBe(importCanvaStrings["en-US"]["addon.import-canva.set.account" as keyof (typeof importCanvaStrings)["en-US"]]);
  });
});
