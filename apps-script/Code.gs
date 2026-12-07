const RESPONSES_SHEET_NAME = 'Form Responses 1';
const QUEUE_CONTROLS_SHEET_NAME = 'Queue Controls';
const CHESS_USERNAME_HEADER = 'Chess.com username';
const GAME_FORMAT_HEADER = 'Preferred game format';
const QUEUE_STATUS_HEADER = 'Queue Status';
const HIDDEN_STATUSES = ['done', 'cleared', 'removed', 'duplicate'];

function doGet() {
    const snapshot = loadQueueSnapshot();
    return ContentService
        .createTextOutput(JSON.stringify(snapshot))
        .setMimeType(ContentService.MimeType.JSON);
}

function loadQueueSnapshot() {
    const spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
    if (!spreadsheet) throw new Error('The script is not attached to a spreadsheet');

    const responseSheet = spreadsheet.getSheetByName(RESPONSES_SHEET_NAME);
    if (!responseSheet) throw new Error(`Missing sheet: ${RESPONSES_SHEET_NAME}`);
    const responseValues = responseSheet.getDataRange().getDisplayValues();
    if (responseValues.length === 0) throw new Error('Response sheet has no header row');

    const headerRow = responseValues[0].map(normalizeHeader);
    const usernameColumn = requiredColumn(headerRow, CHESS_USERNAME_HEADER);
    const statusColumn = requiredColumn(headerRow, QUEUE_STATUS_HEADER);
    const gameFormatColumn = headerRow.indexOf(normalizeHeader(GAME_FORMAT_HEADER));

    const controlsSheet = spreadsheet.getSheetByName(QUEUE_CONTROLS_SHEET_NAME);
    if (!controlsSheet) throw new Error(`Missing sheet: ${QUEUE_CONTROLS_SHEET_NAME}`);
    const controlValue = controlsSheet.getRange('A2').getDisplayValue().trim().toUpperCase();
    if (controlValue !== 'OPEN' && controlValue !== 'CLOSED') {
        throw new Error('Queue Controls!A2 must contain OPEN or CLOSED');
    }

    const entries = [];
    const playingEntries = [];
    for (let index = 1; index < responseValues.length; index += 1) {
        const row = responseValues[index];
        const chessUsername = (row[usernameColumn] || '').trim();
        if (!chessUsername) continue;

        const status = (row[statusColumn] || '').trim().toLowerCase();
        const entry = { chessUsername };
        const gameFormat = gameFormatColumn < 0 ? '' : (row[gameFormatColumn] || '').trim();
        if (gameFormat) entry.gameFormat = gameFormat;
        if (status === '' || status === 'waiting') {
            entries.push(entry);
        } else if (status === 'playing') {
            playingEntries.push(entry);
        } else if (!HIDDEN_STATUSES.includes(status)) {
            throw new Error(`Response row ${index + 1} has an unknown queue status: "${row[statusColumn]}"`);
        }
    }

    return { isOpen: controlValue === 'OPEN', entries, playingEntries };
}

function normalizeHeader(value) {
    return value.trim().toLowerCase();
}

function requiredColumn(headers, name) {
    const index = headers.indexOf(normalizeHeader(name));
    if (index < 0) throw new Error(`Response sheet is missing the "${name}" column`);
    return index;
}
