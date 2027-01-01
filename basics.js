/* Plain foods the big list misses, what plain words mean, and sensible starting amounts. Loaded right after fooddb.js.
   Same row shape as fooddb.js. U = USDA FoodData Central (SR Legacy), O = packet label (Open Food Facts), R = estimate. */
(() => {
  const DB = window.FOODDB || (window.FOODDB = []);
  const DRINK = '1 glass (250 ml)|250;1 can (300 ml)|300;1 bottle (600 ml)|600';
  DB.push(
    ['Salt', 0, 0, '1 teaspoon|6;1 pinch|0.4', 'U', 'namak'],
    ['Jaggery', 383, 0, '1 small piece|10;1 teaspoon|5;1 tablespoon|15', 'R', 'gud gur bellam vellam sharkara'],
    ['Pepsi', 43, 0, DRINK, 'O'], ['7UP', 47, 0, DRINK, 'O'], ['Mirinda, orange', 55, 0, DRINK, 'O'], ['Mountain Dew', 49, 0, DRINK, 'O'],
    ['Sugarcane juice', 58, 0.2, '1 glass|240', 'R', 'ganne ka ras karumbu juice'],
    ['Sapota (chikoo), raw', 83, 0.4, '1 fruit|170', 'U', 'sapodilla chiku chickoo'],
    ['Custard apple (sitaphal), raw', 94, 2.1, '1 fruit|155', 'U', 'sugar apple seethapazham'],
    ['Jackfruit, raw', 95, 1.7, '1 cup|165', 'U', 'chakka kathal'],
    ['Maple syrup', 260, 0, '1 tablespoon|20', 'U'],
    ['Wheat flour, white (maida)', 364, 10.3, '1 tablespoon|8;1 cup|125', 'U', 'flour maida'],
    ['Wheat flour, whole (atta)', 340, 13.2, '1 tablespoon|8;1 cup|120', 'U', 'atta'],
    ['Chickpea flour (besan)', 387, 22.4, '1 tablespoon|6;1 cup|92', 'U', 'besan'],
    ['Semolina (rava, sooji)', 360, 12.7, '1 tablespoon|10;1 cup|167', 'U', 'rava sooji suji'],
    ['Rice flour', 366, 6, '1 tablespoon|10;1 cup|158', 'U'],
    ['Turmeric powder', 312, 9.7, '1 teaspoon|3', 'U', 'haldi manjal'], ['Cumin seeds', 375, 17.8, '1 teaspoon|2.1', 'U', 'jeera'],
    ['Cinnamon, ground', 247, 4, '1 teaspoon|2.6', 'U'], ['Cardamom', 311, 10.8, '1 teaspoon|2', 'U', 'elaichi'], ['Cloves, ground', 274, 6, '1 teaspoon|2.1', 'U', 'laung'],
    ['Coriander seeds', 298, 12.4, '1 teaspoon|1.8', 'U'], ['Black pepper (spice)', 251, 10.4, '1 teaspoon|2.3', 'U'], ['Chilli powder', 282, 13.5, '1 teaspoon|2.7', 'U'],
    ['Mustard seeds', 508, 26.1, '1 teaspoon|2', 'U'], ['Fenugreek seeds (methi)', 323, 23, '1 teaspoon|3.7', 'U'],
    ['Ginger, raw', 80, 1.8, '1 teaspoon|2;1 tablespoon|6', 'U', 'adrak inji'], ['Mint leaves, raw', 44, 3.3, '1 tablespoon|6', 'U', 'pudina'],
  );

  // what a plain word means
  const W = 'Water, NFS', C = 'Coconut water, unsweetened';
  Object.assign(window.USUAL || (window.USUAL = {}), {
    water: W, 'hot water': W, 'warm water': W, 'cold water': W, 'mineral water': W, 'drinking water': W, 'plain water': W, 'boiled water': W, ice: 'Water, tap', 'ice cube': 'Water, tap',
    'soda water': 'Water, carbonated, plain', 'club soda': 'Water, carbonated, plain', 'sparkling water': 'Water, carbonated, plain',
    'coconut water': C, 'tender coconut': C, 'tender coconut water': C,
    sugar: 'Sugar, NFS', 'white sugar': 'Sugar, NFS', salt: 'Salt', jaggery: 'Jaggery', sevenup: '7UP', fivestar: 'Cadbury 5 Star Softer Bar', limca: 'Soft drink, fruit flavored, caffeine free', 'mountain dew': 'Mountain Dew',
    mayo: 'Mayonnaise, regular', eggplant: 'Eggplant, raw', brinjal: 'Eggplant, raw', groundnut: 'Peanuts, NFS', moongfali: 'Peanuts, NFS', walnut: 'Walnuts, excluding honey roasted', cream: 'Cream, NS as to light, heavy, or half and half', 'milk powder': 'Milk, dry, not reconstituted', yogurt: 'Curd (dahi, whole milk)', 'greek yogurt': 'Yogurt, Greek, NS as to type of milk, plain',
    granola: 'Cereal, granola', bun: 'Roll, white, hamburger bun', pea: 'Green peas, fresh, cooked, no added fat', beetroot: 'Beets, raw', okra: 'Okra, fresh, cooked, no added fat', 'red rice': 'Matta rice (cooked)', jackfruit: 'Jackfruit, raw', 'custard apple': 'Custard apple (sitaphal), raw',
    ginger: 'Ginger, raw', mint: 'Mint leaves, raw', coriander: 'Cilantro, raw', 'coriander leave': 'Cilantro, raw', pepper: 'Black pepper (spice)', 'black pepper': 'Black pepper (spice)', chilli: 'Peppers, hot, raw', 'green chilli': 'Peppers, hot, raw', chili: 'Peppers, hot, raw',
    cumin: 'Cumin seeds', jeera: 'Cumin seeds', cinnamon: 'Cinnamon, ground', cardamom: 'Cardamom', clove: 'Cloves, ground', flour: 'Wheat flour, white (maida)', maida: 'Wheat flour, white (maida)', atta: 'Wheat flour, whole (atta)', besan: 'Chickpea flour (besan)', rava: 'Semolina (rava, sooji)', sooji: 'Semolina (rava, sooji)',
  });
  // other names, where the list only has the foreign one
  const ALSO = { 'Peanuts, NFS': 'groundnut moongfali kadalai', 'Mayonnaise, regular': 'mayo', 'Cantaloupe, raw': 'muskmelon kharbuja', 'Soft drink, fruit flavored, caffeine free': 'limca', 'Beets, raw': 'beetroot', 'Cilantro, raw': 'coriander leaves dhania', 'Peppers, hot, raw': 'chilli green chilli mirchi', 'Roll, white, hamburger bun': 'bun',
    'Cadbury 5 Star Softer Bar': 'fivestar', '7UP': 'sevenup', 'Okra, fresh, cooked, no added fat': 'bhindi', 'Whiskey': 'whisky', 'Water, tap': 'ice cubes' };

  // starting amounts. First match wins: [name, portion to start with]. A number in [2] means: only when no count was typed ("peanuts" is a handful, "10 peanuts" is ten)
  const START = [
    [/^Watermelon, raw|^Cantaloupe, raw|^Papaya, raw|^(Cabbage|Lettuce|Spinach|Broccoli|Mushrooms)\b.*, raw|^Eggplant, raw/, '1 cup'],
    [/^Okra, .*cooked/, '1 cup', 1],
    [/^(Strawberr|Blueberr|Blackberr|Raspberr|Cherr|Grapes)\w*, (raw|frozen)|^Radish$/, '1 cup', 1],
    [/^(Tomatoes|Onions), raw/, '1 whole'], [/^(Cucumber|Peppers), raw/, '1 regular'], [/^Potato, NFS/, '1 potato'], [/^Avocado, raw/, '1 fruit'],
    [/^Potato chips/, /bag.*\|28|^1 cup/, 1], [/^Cheese, NFS/, '1 slice'], [/^Oats, raw/, '1 serving (1/2 cup, dry)|40'],
    [/^Coconut, fresh/, '1 piece (2 inches)|45'],
    [/^(Almonds|Cashews|Peanuts|Pistachio nuts|Walnuts|Hazelnuts|Macadamia nuts|Pecans|Pine nuts|Brazil nuts|Mixed nuts|Nuts|Trail mix|Raisins|Currants, dried|Cranberries, dried|Blueberries, dried|Cherries, dried|Wasabi peas|Banana chips$)/, '1 handful, about|28', 1],
    [/^(Tea|Coffee), /, /^1 cup/],
    [/^(Soft drink|Energy drink)/, '1 glass (250 ml)|250'],
  ];
  const split = (p) => p.split(';'), grams = (x) => Number(x.slice(x.lastIndexOf('|') + 1));
  DB.forEach((r) => {
    if (ALSO[r[0]]) r[5] = ((r[5] || '') + ' ' + ALSO[r[0]]).trim();
    if (r[4] !== 'U' || !r[3]) return;
    let u = split(r[3]), to = null, only = 0;
    const rule = START.find(([re]) => re.test(r[0]));
    if (rule) {
      const w = rule[1]; only = rule[2];
      to = typeof w === 'string' && w.includes('|') ? w : u.find((x) => (typeof w === 'string' ? x.startsWith(w) : w.test(x)));
    } else if (/^1 cup/.test(u[0]) && r[1] >= 250) { // a cup of syrup, seeds or dressing is not what anyone means
      to = u.find((x) => /^1 tablespoon/.test(x));
      if (!to && /^(Milk, dry|Cream, heavy|Coffee creamer|Milk, condensed|Dulce|Wheat germ|Cocoa|Sugar, (cinnamon|white, conf)|Candy, sprinkles)|seeds/.test(r[0])) to = `1 tablespoon|${Math.round(grams(u[0]) / 1.6) / 10}`;
    } else if (/^Cream, (NS|light|half)/.test(r[0])) to = '1 tablespoon|15';
    else if (/^Ketchup/.test(r[0])) to = u.find((x) => /^1 tablespoon/.test(x));
    else if (/^Sugar, brown/.test(r[0])) to = u.find((x) => /teaspoon/.test(x));
    else if (/^1 (fl oz|drop)/.test(u[0]) && r[1] < 250) { // drinks: a glass, can or cup, never one ounce
      to = u.find((x) => !/fl oz \(|^1 fl oz|drop|packet|ideline/.test(x) && grams(x) >= 50 && grams(x) <= 600);
      if (!to && /^(Lemon|Lime) juice/.test(r[0])) to = '1 tablespoon|15';
      if (!to) to = '1 glass (250 ml)|250';
    }
    if (!to || to === u[0]) return;
    if (only) { if (!u.includes(to)) u.push(to); r[6] = u.indexOf(to); }
    else u = [to, ...u.filter((x) => x !== to)];
    r[3] = u.join(';');
  });
})();
