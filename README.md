# Family Meal Planner

A small app for the family kitchen:

- **Pantry**: list what's in the apartment (type several items at once, separated by commas, or tap quick-add chips).
- **Meals**: see which meals you can make right now, and which are only missing one or two things. No recipes steps or amounts, just the meal and its ingredients. Add your own family meals, edit or delete the 40 starter meals, or tap **Surprise me** for an idea you haven't had this week.
- **History**: tap **We made this** on a meal (or log one by hand with a date and note) to keep a record. See monthly history, totals and family favorites, and each meal card shows when you last made it.

Salt, pepper, oil and water are always assumed to be on hand.

## Using it

Open the GitHub Pages address for this repo on any phone or computer. On iPhone, tap Share → **Add to Home Screen**; on Android, use the browser menu → **Install app**. It works offline once installed.

Data is saved in the browser on each device. To copy it to another phone, use **More → Export backup**, send the file, then **Import backup** on the other phone.

## Hosting on GitHub Pages

1. Repo **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, and save.
3. After a minute the app is live at `https://<your-username>.github.io/<repo-name>/`.

(Pages is free for public repos; private repos need a paid GitHub plan.)

## Files

Plain HTML, CSS and JavaScript with no build step:

- `index.html`, `styles.css`, `app.js`: the app
- `recipes.js`: starter meals and quick-add items (edit freely)
- `manifest.webmanifest`, `sw.js`, `icon*`: home screen install and offline support

To run it locally: `python3 -m http.server` in this folder, then open http://localhost:8000.
