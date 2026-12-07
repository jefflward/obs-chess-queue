# OBS Chess Queue

A local TypeScript/Node.js OBS overlay that reads viewer signups from a Google Form's response spreadsheet through a small Google Apps Script web endpoint. The form and spreadsheet stay in your Google account; this app runs on the computer running OBS.

The overlay reads the Chess.com username, preferred game format, row status, and a queue open/closed cell. The Apps Script endpoint returns only the queue status, usernames, and game formats; it does not return email addresses or other response fields. The app never writes to the spreadsheet.

## Requirements

- Node.js 22 or newer
- A Google Form linked to a Google spreadsheet
- A Google Cloud service account with read-only access to that spreadsheet

## Prepare the form and spreadsheet

1. Add a required Form question titled `Chess.com username`.
2. Add a required multiple-choice question titled `Preferred game format`. The overlay displays this choice beside each username when present.
3. Link the Form to a Google spreadsheet.
4. In the response tab, add a `Queue Status` header in the first unused column. Leave new responses blank or set their status to `Waiting`. The overlay moves `Playing` rows to the top of the queue with a green highlight, and hides rows marked `Done`, `Cleared`, `Removed`, or `Duplicate`.
5. Add a `Queue Controls` tab. Put `Queue Status` in cell A1 and `OPEN` or `CLOSED` in A2.
6. Keep the spreadsheet private. The app uses a read-only service account; it does not publish the responses or expose email addresses.

The Form's **Accepting responses** setting and `Queue Controls!A2` are separate controls. Toggle both when opening or closing the queue.

## Set up the Apps Script feed

1. In the linked spreadsheet, open **Extensions → Apps Script**.
2. Replace the starter code in `Code.gs` with the contents of [`apps-script/Code.gs`](./apps-script/Code.gs), then save.
3. Select **Deploy → New deployment**, choose **Web app**, set **Execute as** to **Me**, and set **Who has access** to **Anyone**. Authorize the script when prompted.
4. Copy the web app URL ending in `/exec`. To find it later, open the Apps Script project and choose **Deploy → Manage deployments**, select the web app deployment, and copy its **Web app URL**. The endpoint is publicly reachable and returns queue usernames and game formats, so keep the URL in a private note and do not add it to this repository or add private fields to the response.

## Run locally

```sh
npm install
cp .env.example .env
```

Paste the Apps Script URL into `GOOGLE_APPS_SCRIPT_URL` in `.env`. The `.env` file is local and is excluded from Git. By default, the script expects the response tab to be named `Form Responses 1`, with `Chess.com username`, `Preferred game format`, and `Queue Status` headers. The game-format column is optional. If your response tab has a different name, change `RESPONSES_SHEET_NAME` in `apps-script/Code.gs` before deploying.

Run the app:

```sh
npm run dev
```

Open `http://127.0.0.1:3010/` to preview the overlay. In OBS, add a **Browser Source** with that URL. The overlay refreshes every 15 seconds by default; use `?refresh=30` to change the interval, or `?theme=ocean` to select the ocean theme.

For a visual preview without Google credentials, set `DEMO_MODE=true` in `.env`. Demo mode uses sample entries and does not access Google Sheets.

## Manual queue workflow

- New Form responses with a blank status appear as waiting.
- Mark an entry `Playing` to move it to the top of the queue.
- Mark an entry `Done`, `Cleared`, `Removed`, or `Duplicate` to hide it from the overlay.
- At stream end, turn off Form responses and set `Queue Controls!A2` to `CLOSED`. The overlay keeps the waiting list visible with a closed status.
- Before the next stream, mark any remaining entries `Cleared`, set the cell back to `OPEN`, and accept Form responses again.

## Development

- `npm run dev` — Run the local server in watch mode.
- `npm test` — Type-check and run the focused tests.
- `npm run build` — Compile TypeScript to `dist/`.
