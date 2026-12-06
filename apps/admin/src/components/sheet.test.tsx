// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReasonField } from "./ReasonField.js";
import { Select } from "./Select.js";
import { Sheet } from "./Sheet.js";
import { auditHref, ToastProvider, useToast } from "./Toast.js";

const adminCss = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), "../styles/admin.css"),
  "utf8",
);

let host: HTMLElement;
let root: Root;

async function render(node: ReactNode) {
  await act(async () => {
    root.render(
      <MemoryRouter>
        <ToastProvider>{node}</ToastProvider>
      </MemoryRouter>,
    );
  });
}

const button = (name: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("button")].find(
    (element) => (element.getAttribute("aria-label") ?? element.textContent?.trim()) === name,
  );

async function click(element: HTMLElement | undefined | null) {
  if (!element) {
    throw new Error("Nothing to click");
  }
  await act(async () => element.click());
}

async function key(init: KeyboardEventInit, target: EventTarget = document) {
  await act(async () => {
    target.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, ...init }));
  });
}

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("Sheet (Admin 2.0)", () => {
  it("asks its question, says the consequence and what changes, and names the action", async () => {
    await render(
      <Sheet
        open
        title="Change the trial?"
        description="New trials get the new length."
        changes={[{ label: "Trial days", now: "3", after: "7" }]}
        confirmLabel="Save Offer"
        confirmTone="primary"
        onClose={() => undefined}
        onConfirm={() => undefined}
      >
        <p>Fields</p>
      </Sheet>,
    );
    const dialog = document.querySelector('[role="dialog"]');
    expect(dialog?.getAttribute("aria-label")).toBe("Change the trial?");
    expect(dialog?.textContent).toContain("New trials get the new length.");
    const change = dialog?.querySelector("table.sheet-changes")?.textContent ?? "";
    expect(change).toContain("Trial days");
    expect(change).toContain("3");
    expect(change).toContain("7");
    expect(button("Save Offer")?.className).toContain("btn-primary");
    expect(button("Cancel")).toBeDefined();
  });

  it("sets Now and After apart from the value they belong to, a hairline between rows", async () => {
    // Admin's own rules for this table, so the cells are measured as Staff see them. jsdom parses
    // neither the whole stylesheet nor custom properties: the rules are taken out and the
    // stylesheet's own tokens put in place.
    const tokens = new Map(
      [...adminCss.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [
        name ?? "",
        value?.trim() ?? "",
      ]),
    );
    const style = document.createElement("style");
    style.textContent = [...adminCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter(([, selector]) => selector?.includes(".sheet-changes"))
      .map(([rule]) => rule)
      .join("\n")
      .replace(/var\((--[\w-]+)\)/g, (whole, name: string) => tokens.get(name) ?? whole);
    document.head.append(style);
    try {
      await render(
        <Sheet
          open
          title="Apply this proposal?"
          description="Vision reads it from now on."
          changes={[{ label: "Status", now: "Open", after: "Applied" }]}
          confirmLabel="Apply"
          confirmTone="primary"
          onClose={() => undefined}
          onConfirm={() => undefined}
        >
          <p>Fields</p>
        </Sheet>,
      );
      const table = document.querySelector<HTMLTableElement>("table.sheet-changes");
      const cells = [...(table?.querySelectorAll<HTMLElement>("th, td") ?? [])];
      expect(cells.map((cell) => cell.textContent)).toEqual([
        "Value",
        "Now",
        "After",
        "Status",
        "Open",
        "Applied",
      ]);
      // At least `space.gap.sm` between columns and above and below, so "Status Open Applied"
      // never runs together.
      const px = (value: string) => Number.parseFloat(value) || 0;
      for (const cell of cells.filter((cell) => cell.nextElementSibling)) {
        expect(px(getComputedStyle(cell).paddingRight)).toBeGreaterThanOrEqual(8);
      }
      for (const cell of cells) {
        expect(px(getComputedStyle(cell).paddingTop)).toBeGreaterThanOrEqual(8);
        expect(px(getComputedStyle(cell).paddingBottom)).toBeGreaterThanOrEqual(8);
      }
      const row = table?.querySelector<HTMLElement>("tbody tr th");
      expect(row ? getComputedStyle(row).borderTopStyle : "").toBe("solid");
      expect(table ? getComputedStyle(table).width : "").toBe("100%");
    } finally {
      style.remove();
    }
  });

  it("fills only a destructive confirm with danger", async () => {
    await render(
      <Sheet
        open
        title="Take down this jersey?"
        description="It is gone for good."
        confirmLabel="Take down"
        onClose={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    expect(button("Take down")?.className).toContain("btn-destructive");
  });

  it("confirms with ⌘↵ or Ctrl+↵, never while the confirm is off, and closes with Esc", async () => {
    const onConfirm = vi.fn();
    const onClose = vi.fn();
    function Harness() {
      const [ready, setReady] = useState(false);
      return (
        <Sheet
          open
          title="Close this report?"
          description="x"
          confirmLabel="Close report"
          confirmDisabled={!ready}
          onClose={onClose}
          onConfirm={onConfirm}
        >
          <button type="button" onClick={() => setReady(true)}>
            Ready
          </button>
        </Sheet>
      );
    }
    await render(<Harness />);
    await key({ key: "Enter", metaKey: true });
    expect(onConfirm).not.toHaveBeenCalled();
    await click(button("Ready"));
    await key({ key: "Enter", metaKey: true });
    await key({ key: "Enter", ctrlKey: true });
    expect(onConfirm).toHaveBeenCalledTimes(2);
    await key({ key: "Enter" });
    expect(onConfirm).toHaveBeenCalledTimes(2);
    // The hint sits beside the confirm, so the button's name stays the action's.
    expect(button("Close report")?.nextElementSibling?.textContent).toBe("⌘↵");
    await key({ key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps its name and width while working, and refuses a second press", async () => {
    const onConfirm = vi.fn();
    await render(
      <Sheet
        open
        title="Hide this jersey?"
        description="x"
        confirmLabel="Hide"
        confirming
        onClose={() => undefined}
        onConfirm={onConfirm}
      />,
    );
    const confirm = button("Hide");
    expect(confirm?.getAttribute("aria-busy")).toBe("true");
    expect(confirm?.disabled).toBe(true);
    expect(confirm?.querySelector(".btn-spinner")).not.toBeNull();
    expect(confirm?.querySelector(".btn-label")?.textContent).toBe("Hide");
    await click(confirm);
    await key({ key: "Enter", metaKey: true });
    expect(onConfirm).not.toHaveBeenCalled();
    expect(button("Cancel")?.disabled).toBe(true);
  });

  it("is not there when it is closed", async () => {
    await render(
      <Sheet
        open={false}
        title="x"
        description="x"
        confirmLabel="x"
        onClose={() => undefined}
        onConfirm={() => undefined}
      />,
    );
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });
});

describe("Toast", () => {
  function Shows({ message, id }: { message: string; id?: string }) {
    const toast = useToast();
    return (
      <button
        type="button"
        onClick={() =>
          toast.show({
            message,
            audit: { action: "user_jersey.hidden", targetType: "user_jersey", targetId: id },
          })
        }
      >
        {`Show ${message}`}
      </button>
    );
  }

  it("confirms a finished action and links to its audit record", async () => {
    await render(<Shows message="Jersey hidden." id="00000000-0000-4000-9000-000000000001" />);
    await click(button("Show Jersey hidden."));
    const toast = document.querySelector('[role="status"].toast');
    expect(toast?.textContent).toContain("Jersey hidden.");
    expect(toast?.querySelector("a")?.getAttribute("href")).toBe(
      "/audit?audit_action=user_jersey.hidden&audit_target=user_jersey&audit_target_id=00000000-0000-4000-9000-000000000001",
    );
  });

  it("shows one at a time and leaves after five seconds", async () => {
    vi.useFakeTimers();
    await render(
      <>
        <Shows message="First." />
        <Shows message="Second." />
      </>,
    );
    await click(button("Show First."));
    await click(button("Show Second."));
    const toasts = [...document.querySelectorAll(".toast")].map((t) => t.textContent);
    expect(toasts).toHaveLength(1);
    expect(toasts[0]).toContain("Second.");
    await act(async () => {
      vi.advanceTimersByTime(4900);
    });
    expect(document.querySelector(".toast")).not.toBeNull();
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(document.querySelector(".toast")).toBeNull();
  });

  it("builds the audit address from what it knows", () => {
    expect(auditHref({ action: "ingest_mapping.saved" })).toBe(
      "/audit?audit_action=ingest_mapping.saved",
    );
    expect(auditHref({ action: "offer.changed", targetType: "offer" })).toBe(
      "/audit?audit_action=offer.changed&audit_target=offer",
    );
  });
});

describe("ReasonField", () => {
  it("offers quick reasons that fill the reason, which stays editable", async () => {
    function Harness() {
      const [value, setValue] = useState("");
      return (
        <ReasonField
          id="hide-reason"
          label="Reason"
          value={value}
          onChange={setValue}
          reasons={["Offensive content", "Spam or advertising"]}
        />
      );
    }
    await render(<Harness />);
    const area = document.querySelector<HTMLTextAreaElement>("#hide-reason");
    await click(button("Spam or advertising"));
    expect(area?.value).toBe("Spam or advertising");
    expect(button("Spam or advertising")?.getAttribute("aria-pressed")).toBe("true");
    expect(button("Offensive content")?.getAttribute("aria-pressed")).toBe("false");
    expect(area?.disabled).toBe(false);
    expect(document.querySelector("label[for=hide-reason]")?.textContent).toBe("Reason");
  });
});

describe("Select", () => {
  function Harness({ onPick }: { onPick: (value: string) => void }) {
    const [value, setValue] = useState<"actioned" | "dismissed" | "withdrawn" | null>(null);
    return (
      <Select
        id="outcome"
        label="Outcome"
        placeholder="Choose an outcome"
        value={value}
        // Three choices, so up and down land on different ones.
        options={[
          { value: "actioned", label: "Actioned" },
          { value: "dismissed", label: "Dismissed" },
          { value: "withdrawn", label: "Withdrawn" },
        ]}
        onChange={(next) => {
          setValue(next);
          onPick(next);
        }}
      />
    );
  }

  it("is a labelled trigger that opens a list of choices", async () => {
    await render(<Harness onPick={() => undefined} />);
    const trigger = document.querySelector<HTMLButtonElement>("#outcome");
    expect(trigger?.getAttribute("aria-haspopup")).toBe("listbox");
    expect(trigger?.textContent).toContain("Choose an outcome");
    expect(document.querySelector("label[for=outcome]")?.textContent).toBe("Outcome");
    expect(document.querySelector("select")).toBeNull();
    await click(trigger);
    expect(trigger?.getAttribute("aria-expanded")).toBe("true");
    const options = [...document.querySelectorAll('[role="option"]')].map((o) => o.textContent);
    expect(options).toEqual(["Actioned", "Dismissed", "Withdrawn"]);
  });

  it("picks with a click or the arrow keys and Enter, and Esc closes back to the trigger", async () => {
    const onPick = vi.fn();
    await render(<Harness onPick={onPick} />);
    const trigger = document.querySelector<HTMLButtonElement>("#outcome");
    await click(trigger);
    await click(document.querySelectorAll<HTMLElement>('[role="option"]')[1]);
    expect(onPick).toHaveBeenLastCalledWith("dismissed");
    expect(trigger?.textContent).toContain("Dismissed");
    expect(document.querySelector('[role="listbox"]')).toBeNull();

    await click(trigger);
    const list = document.querySelector<HTMLElement>('[role="listbox"]');
    expect(document.querySelector('[role="option"][aria-selected="true"]')?.textContent).toBe(
      "Dismissed",
    );
    await key({ key: "ArrowUp" }, list ?? document);
    await key({ key: "Enter" }, list ?? document);
    expect(onPick).toHaveBeenLastCalledWith("actioned");

    await click(trigger);
    await key({ key: "Escape" }, document.querySelector('[role="listbox"]') ?? document);
    expect(document.querySelector('[role="listbox"]')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
