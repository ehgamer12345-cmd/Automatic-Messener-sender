import { describe, expect, it } from "vitest";
import { NAME_PLACEHOLDER, renderMessage } from "../../src/core/template";

describe("renderMessage", () => {
  it("exports NAME_PLACEHOLDER as {nome}", () => {
    expect(NAME_PLACEHOLDER).toBe("{nome}");
  });

  it("replaces multiple occurrences of {nome}", () => {
    expect(renderMessage("Olá {nome}, tudo bem {nome}?", "Maria")).toBe(
      "Olá Maria, tudo bem Maria?",
    );
  });

  it("returns body unchanged when there is no {nome}", () => {
    expect(renderMessage("Mensagem sem marcador.", "Maria")).toBe(
      "Mensagem sem marcador.",
    );
  });

  it("leaves {Nome} with different casing literal", () => {
    expect(renderMessage("Olá {Nome}, bem-vindo {nome}.", "João")).toBe(
      "Olá {Nome}, bem-vindo João.",
    );
  });

  it("inserts names containing regex replacement sequences literally", () => {
    expect(renderMessage("Oi {nome}!", "Ana $& $1")).toBe("Oi Ana $& $1!");
  });
});
