# Streak: habits and fitness

A mobile-friendly habit tracker with a daily streak, a calorie log, workout plans and a weight goal.
Plain HTML, CSS and JavaScript: no accounts, no server, no tracking.

**Your data stays on your device.** Everything you log is kept in your own browser and is never sent anywhere. The only lookup is
"Search packet foods online", which sends the words you typed to Open Food Facts when you tap it. The lettering
(the Inter font) is loaded from Google Fonts. Use the profile button to download
a backup or move it to another device. Clearing the browser's data for this site erases what you logged.

**Put it on your phone:** open the page, then choose "Add to Home Screen". After the first visit it also works offline.

Calories and goals are estimates, not medical advice.

## Food data and credits
- **USDA FoodData Central, FNDDS 2021-2023**: public domain (CC0).
- **Indian Nutrient Databank (INDB)**: Jaacks et al., Current Developments in Nutrition, 2024,
  https://github.com/lindsayjaacks/Indian-Nutrient-Databank-INDB- . Some deep-fried dishes are left out and some serving weights are changed.
- **Open Food Facts**: https://openfoodfacts.org , packaged foods, available under the Open Database License (ODbL),
  https://opendatacommons.org/licenses/odbl/1-0/ . These are the rows marked `O` in `fooddb.js`.
- **Regional and standard dishes**: worked out from typical recipes with USDA ingredient values, marked as estimates.
- **Activities**: MET values from the [2024 Adult Compendium of Physical Activities](https://pacompendium.com/).
  Steps to distance: Hoeger et al. 2008, "One-mile step count at walking and running speeds".
- **PDF reading**: [PDF.js](https://mozilla.github.io/pdf.js/), Apache License 2.0 (`vendor/LICENSE-pdfjs.txt`).
