import { expect, test } from "bun:test";
import { centsToInput, eur, investedFromPerformance, parseCents, parsePercent, signedPct } from "../src/money.ts";
import { addMonths, monthRange, parseMonthLabel } from "../src/months.ts";

test.each([
  ["12 480,00 €", 1248000], // espace insécable, comme dans l'export du Sheet
  ["−55,99", -5599], // signe moins typographique
  ["1234.5", 123450],
  ["0,07", 7],
  ["-0", 0],
  ["  ", null],
])("parseCents(%p) → %p", (input, cents) => expect(parseCents(input)).toBe(cents));

test.each(["abc", "1,234.56", "12,345"])("parseCents refuse %p", (input) => expect(() => parseCents(input)).toThrow());

test("pourcentages, champs de saisie et formats français", () => {
  expect(parsePercent("+15,23 %")).toBe(15.23);
  expect(parsePercent("")).toBeNull();
  expect(centsToInput(-5)).toBe("-0,05");
  expect(eur(1234567).replace(/\s/g, " ")).toBe("12 345,67 €");
  expect(signedPct(-0.0013).replace(/\s/g, " ")).toBe("-0,13 %");
  // 2 300,00 € affichés avec +15 % de performance : 2 000,00 € investis.
  expect(investedFromPerformance(230000, 15)).toBe(200000);
  expect(() => investedFromPerformance(1000, -100)).toThrow();
});

test("mois", () => {
  expect(addMonths("2026-01", -1)).toBe("2025-12");
  expect(monthRange("2025-11", "2026-02")).toEqual(["2025-11", "2025-12", "2026-01", "2026-02"]);
  const labels = { "décembre 2025": "2025-12", "Aout 2026": "2026-08", "févr. 2026": "2026-02", "12/2025": "2025-12", "2026-03": "2026-03", "jui 2026": null, Total: null };
  for (const [label, month] of Object.entries(labels)) expect(parseMonthLabel(label)).toBe(month);
});
