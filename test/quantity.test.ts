import { describe, expect, it } from "vitest";
import { amountFactor, describeAmount, parseAmount, parsePortion, singularFood } from "@/lib/quantity";

const p = (s: string) => {
  const a = parseAmount(s);
  return [a.qty, a.unit?.id ?? null, a.food];
};

describe("parseAmount", () => {
  it("splits counts, units and food, keeping brands together", () => {
    expect(p("2 eggs")).toEqual([2, null, "eggs"]);
    expect(p("150g chicken breast")).toEqual([150, "g", "chicken breast"]);
    expect(p("1/2 cup of Siggi's vanilla")).toEqual([0.5, "cup", "Siggi's vanilla"]);
    expect(p("1 1/2 cups brown rice")).toEqual([1.5, "cup", "brown rice"]);
    expect(p("½ cup oats")).toEqual([0.5, "cup", "oats"]);
    expect(p("half a cup of yogurt")).toEqual([0.5, "cup", "yogurt"]);
    expect(p("a spoonful of peanut butter")).toEqual([1, "tbsp", "peanut butter"]);
    expect(p("2 tbsp olive oil")).toEqual([2, "tbsp", "olive oil"]);
    expect(p("3 slices Dave's Killer Bread")).toEqual([3, "slice", "Dave's Killer Bread"]);
    expect(p("about 4 oz salmon")).toEqual([4, "oz", "salmon"]);
    expect(p("two bananas")).toEqual([2, null, "bananas"]);
    expect(p("2x protein bar")).toEqual([2, null, "protein bar"]);
  });

  it("treats no amount as one, not explicit", () => {
    const a = parseAmount("siggis vanilla");
    expect([a.qty, a.unit, a.food, a.explicit]).toEqual([1, null, "siggis vanilla", false]);
  });
});

describe("parsePortion", () => {
  it("reads saved portions, including earlier adjustments", () => {
    expect(parsePortion("1 large")).toMatchObject({ qty: 1, unit: null, descriptor: "large" });
    expect(parsePortion("2 × 1 large")).toMatchObject({ qty: 2, descriptor: "large" });
    const c = parsePortion("1½ of about 1 cup (150 g)");
    expect(c.qty).toBe(1.5);
    expect(c.unit?.id).toBe("cup");
  });
});

describe("amountFactor", () => {
  it("multiplies counts by one saved unit", () => {
    expect(amountFactor(parseAmount("2 eggs"), { portion: "1 large" })).toBe(2);
    expect(amountFactor(parseAmount("3 eggs"), { portion: "2 × 1 large" })).toBe(1.5);
  });
  it("converts within weight and within volume", () => {
    expect(amountFactor(parseAmount("200 g rice"), { portion: "about 1 cup", grams: 160 })).toBe(1.25);
    expect(amountFactor(parseAmount("1 cup yogurt"), { portion: "1/2 cup" })).toBe(2);
    expect(amountFactor(parseAmount("2 tbsp yogurt"), { portion: "1 cup" })).toBeCloseTo(0.125);
    expect(amountFactor(parseAmount("8 oz chicken"), { portion: "100 g" })).toBeCloseTo(2.268);
  });
  it("refuses conversions it can't do safely", () => {
    expect(amountFactor(parseAmount("1 cup eggs"), { portion: "1 large" })).toBeNull();
    expect(amountFactor(parseAmount("100 g egg"), { portion: "1 large" })).toBeNull();
  });
});

describe("describeAmount and singularFood", () => {
  it("describes the amount eaten", () => {
    expect(describeAmount(parseAmount("2 eggs"), "1 large")).toBe("2 large");
    expect(describeAmount(parseAmount("150 g chicken"), "100 g")).toBe("150 g");
    expect(describeAmount(parseAmount("1/2 cup oats"), "1 cup")).toBe("½ cup");
  });
  it("singularizes the food for database search", () => {
    expect(singularFood("eggs")).toBe("egg");
    expect(singularFood("blueberries")).toBe("blueberry");
    expect(singularFood("tomatoes")).toBe("tomato");
    expect(singularFood("hummus")).toBe("hummus");
    expect(singularFood("Siggi's vanilla")).toBe("Siggi's vanilla");
  });
});
