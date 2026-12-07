import 'dotenv/config';

function positiveInteger(value: string | undefined, fallback: number, name: string): number {
    if (value === undefined || value.trim() === '') return fallback;
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed <= 0) {
        throw new Error(`${name} must be a positive integer`);
    }
    return parsed;
}

const demoSetting = (process.env.DEMO_MODE ?? 'false').trim().toLowerCase();
if (demoSetting !== 'true' && demoSetting !== 'false') {
    throw new Error('DEMO_MODE must be true or false');
}

export const config = {
    host: process.env.HOST?.trim() || '127.0.0.1',
    port: positiveInteger(process.env.PORT, 3010, 'PORT'),
    demoMode: demoSetting === 'true',
    appsScriptUrl: process.env.GOOGLE_APPS_SCRIPT_URL?.trim() || undefined,
    credentialsPath: process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim() || undefined,
    spreadsheetId: process.env.GOOGLE_SPREADSHEET_ID?.trim() || undefined,
    responsesRange: process.env.GOOGLE_RESPONSES_RANGE?.trim() || "'Form Responses 1'!A:Z",
    queueControlRange: process.env.GOOGLE_QUEUE_CONTROL_RANGE?.trim() || "'Queue Controls'!A2",
    chessUsernameHeader: process.env.GOOGLE_CHESS_USERNAME_HEADER?.trim() || 'Chess.com username',
    queueStatusHeader: process.env.GOOGLE_QUEUE_STATUS_HEADER?.trim() || 'Queue Status',
    gameFormatHeader: process.env.GOOGLE_GAME_FORMAT_HEADER?.trim() || 'Preferred game format',
};
