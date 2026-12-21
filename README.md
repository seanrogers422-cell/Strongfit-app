# StrongFit — Google Sheets integration

This is a staged update to the original static StrongFit PWA. The existing Netlify URL and local-storage keys for workouts, drafts, progress and settings are retained. Existing workouts/PRs stay on the current device. No sample measurement data is seeded. Export your existing app history before deployment.

## Deploy
1. Keep the original GitHub commit as a rollback point. Upload the contents of this package (not the containing folder) to the existing repo, retaining the same Netlify site and origin. Review the commit before deploying. Netlify should publish the root as before.
2. Google Cloud: enable Sheets, Drive and Picker APIs; set up the OAuth consent screen with your personal Google account as a test user; use the drive.file scope. The public OAuth client ID in sheets.js has the live Netlify origin. There is no client secret in the app.
3. Create a browser API key in the same Google Cloud project. Restrict Websites to both https://strongfitapp.netlify.app/* and https://docs.google.com/* and API restrictions to Google Picker API. Keep the key in your own possession; do not commit it. See https://developers.google.com/workspace/drive/picker/guides/web-picker.
4. Open the app, Connect Google (personal account), open Connection settings, enter the restricted browser key, and Choose sheet. Select the native Google Sheet created from StrongFit_Training_Tracker.xlsx. The selector grants access only to the chosen file. The sheet ID is saved locally, not in source code. Authentication tokens are in memory only and expire; reconnect when needed.

## Logging
Choose week and session. Complete warm-up, set entries (mark Done), post-workout stretches, and tap Finish Workout. This stores a pending item and local history. Tap Sync on the workout tab when connected to write it to the workbook. Recovery tab logs conditioning and mobility; Progress contains weekly spreadsheet check-ins plus previous local PR logging. The app uses the workout definitions and scheduled IDs in the sheet; it refuses to overwrite existing different results. Keep IDs stable. For a new exercise or extra programmed set, add corresponding Set Log row(s) for future sessions before logging. Completed rows remain history. On a conflicting write, inspect the sheet and the exported pending record before making a correction. Do not use concurrent sync from multiple devices.

Use one personal spreadsheet per device. Legacy history remains local and exportable; it is not auto-migrated into the new program's history. Backup includes pending records, drafts, and progress. Native Sheets, Google OAuth, Picker and Netlify deployment require a live test on the owner account.

## Local testing
Serve the folder statically. Access to Google only works from configured OAuth origins. The Google APIs are not needed for cached workouts, and are never handled by the service worker. No workout data is included in the source package.
