import { describe, expect, it } from "vitest";
import { aboutSheet, openEdit, saveEdit, typeEdit, usernameSheet } from "../src/profile/field-edit";

const edit = (value: string) => typeEdit(openEdit(""), value);
const fails = () => Promise.reject(new Error("offline"));

describe("saveEdit", () => {
  it("says saved when the save goes through", async () => {
    await expect(saveEdit(edit("Samler"), { save: () => Promise.resolve() })).resolves.toEqual({
      saved: true,
    });
  });

  it("keeps the input when the save fails", async () => {
    const result = await saveEdit(edit("Samler Serie A"), { save: fails });
    expect(result).toEqual({
      saved: false,
      edit: { value: "Samler Serie A", problem: "failed" },
    });
  });

  it("calls the failure a taken name when the name turns out to be taken", async () => {
    const result = await saveEdit(edit("nicklas"), {
      save: fails,
      isTaken: () => Promise.resolve(true),
    });
    expect(result).toMatchObject({ saved: false, edit: { value: "nicklas", problem: "taken" } });
  });

  it("stays an ordinary failure when the name cannot be checked either", async () => {
    const result = await saveEdit(edit("nicklas"), { save: fails, isTaken: fails });
    expect(result).toMatchObject({ saved: false, edit: { problem: "failed" } });
  });
});

describe("usernameSheet", () => {
  const current = "nicklas_e";

  it("says Optaget for a taken name and does not let it be saved", () => {
    const view = usernameSheet(edit("nicklas"), current, { handle: "nicklas", status: "taken" });
    expect(view).toMatchObject({ error: "Optaget", canSave: false });
  });

  it("says Ledigt for a free name", () => {
    const view = usernameSheet(edit("nicklas_eskou"), current, {
      handle: "nicklas_eskou",
      status: "available",
    });
    expect(view).toMatchObject({ confirmation: "Ledigt", canSave: true, buttonLabel: "Gem" });
  });

  it("ignores the answer for an older draft", () => {
    const view = usernameSheet(edit("nicklas_es"), current, {
      handle: "nicklas_eskou",
      status: "available",
    });
    expect(view.confirmation).toBeUndefined();
    expect(view.canSave).toBe(false);
  });

  it("lets the unchanged name be saved without a check", () => {
    expect(usernameSheet(edit(current), current, null).canSave).toBe(true);
  });

  it("says the rule for a name that can never be used", () => {
    const view = usernameSheet(edit("9 lives"), current, null);
    expect(view.canSave).toBe(false);
    expect(view.error).toContain("3–30");
  });

  it("offers Prøv igen after a failed save and says the text is still there", () => {
    const failed = { value: "nicklas_eskou", problem: "failed" as const };
    const view = usernameSheet(failed, current, { handle: "nicklas_eskou", status: "available" });
    expect(view).toMatchObject({
      error: "Kunne ikke gemme. Din tekst står her endnu.",
      buttonLabel: "Prøv igen",
      canSave: true,
    });
  });

  it("says Optaget when the save itself found the name taken", () => {
    const view = usernameSheet({ value: "nicklas", problem: "taken" }, current, null);
    expect(view).toMatchObject({ error: "Optaget", canSave: false });
  });

  it("drops the old failure as soon as the Collector types", () => {
    const typed = typeEdit({ value: "a_b", problem: "failed" }, "a_bc");
    expect(typed).toEqual({ value: "a_bc", problem: null });
  });
});

describe("aboutSheet", () => {
  it("counts the characters against the limit", () => {
    expect(aboutSheet(edit("Hej")).counter).toBe("3 af 500");
  });

  it("offers Prøv igen after a failed save", () => {
    expect(aboutSheet({ value: "Hej", problem: "failed" })).toMatchObject({
      error: "Kunne ikke gemme. Din tekst står her endnu.",
      buttonLabel: "Prøv igen",
    });
  });
});
