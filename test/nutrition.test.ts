import { describe, expect, it } from "vitest";
import { normalizeOffProduct, normalizeUsdaFood } from "@/lib/nutrition";
import { applyFactor, toReviewItem } from "@/components/ReviewList";

describe("Open Food Facts", () => {
  it("scales per-100 g values to the labeled serving", () => {
    const m = normalizeOffProduct({
      code: "123",
      product_name: "Vanilla Skyr",
      brands: "Siggi's, Icelandic Provisions",
      serving_size: "150 g",
      serving_quantity: 150,
      nutriments: {
        "energy-kcal_100g": 73.3,
        proteins_100g: 10,
        carbohydrates_100g: 7.3,
        fat_100g: 0,
        fiber_100g: 0,
      },
    })!;
    expect(m.brand).toBe("Siggi's");
    expect(m.servingGrams).toBe(150);
    expect(m.perServing.calories).toBe(110);
    expect(m.perServing.protein).toBe(15);
    expect(m.sourceUrl).toContain("/product/123");
  });

  it("falls back to kJ and to a 100 g serving", () => {
    const m = normalizeOffProduct({ product_name: "Crackers", nutriments: { energy_100g: 1674 } })!;
    expect(m.serving).toBe("100 g");
    expect(m.perServing.calories).toBe(400);
  });

  it("skips products without energy", () => {
    expect(normalizeOffProduct({ product_name: "Mystery", nutriments: {} })).toBeNull();
  });
});

describe("USDA", () => {
  it("reads nutrients by number and uses gram servings", () => {
    const m = normalizeUsdaFood({
      fdcId: 1,
      description: "Egg, whole, cooked, hard-boiled",
      dataType: "SR Legacy",
      servingSize: 50,
      servingSizeUnit: "g",
      householdServingFullText: "1 large",
      foodNutrients: [
        { nutrientNumber: "208", unitName: "KCAL", value: 155 },
        { nutrientNumber: "208", unitName: "kJ", value: 649 },
        { nutrientNumber: "203", value: 12.6 },
        { nutrientNumber: "204", value: 10.6 },
        { nutrientNumber: "205", value: 1.1 },
        { nutrientNumber: "291", value: 0 },
      ],
    })!;
    expect(m.per100g?.calories).toBe(155);
    expect(m.perServing.calories).toBe(78);
    expect(m.perServing.protein).toBe(6.3);
    expect(m.serving).toBe("1 large (50 g)");
  });

  it("accepts Atwater energy when 208 is missing", () => {
    const m = normalizeUsdaFood({
      fdcId: 2,
      description: "Banana",
      foodNutrients: [{ nutrientNumber: "958", unitName: "KCAL", value: 98 }],
    })!;
    expect(m.perServing.calories).toBe(98);
    expect(m.serving).toBe("100 g");
  });
});

describe("portion adjustment", () => {
  it("scales macros and grams by the chosen factor", () => {
    const r = toReviewItem({
      id: "a",
      name: "Rice",
      source: "estimate",
      portion: "about 1 cup",
      grams: 160,
      macros: { calories: 200, protein: 4, carbs: 44, fat: 0.4, fiber: 0.6 },
    });
    const out = applyFactor({ ...r, factor: 1.5 });
    expect(out.macros.calories).toBe(300);
    expect(out.grams).toBe(240);
    expect(out.portion).toBe("1½ of about 1 cup");
    expect(applyFactor(r)).toBe(r.item);
  });
});
