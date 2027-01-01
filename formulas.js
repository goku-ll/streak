/* The Goals formulas, a common gym rule of thumb. Change the numbers here and the app follows.
   Calories a day = weight in kg x 2.2 x a number from this chart. Level 1 is the gentlest, level 3 the strongest.
   Protein a day  = weight in kg x 2, or x 1.6 above 90 kg. */
window.FORMULAS = {
  poundsPerKg: 2.2,
  lose: { moderate: [12, 11, 10], extreme: [9, 8, 7] },
  keep: [13, 14, 15], // mostly sitting, somewhat active, very active
  gain: { moderate: [16, 17, 18], extreme: [19, 20, 21] },
  protein: { upTo90: 2, above90: 1.6 },
  lowest: { male: 1500, female: 1200 }, // safety: the app never works out fewer calories than this
};
