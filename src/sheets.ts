import { existsSync } from 'node:fs';
import path from 'node:path';
import { google, type sheets_v4 } from 'googleapis';
import { config } from './config.js';

export interface QueueEntry {
    chessUsername: string;
    gameFormat?: string;
}

export interface QueueSnapshot {
    isOpen: boolean;
    entries: QueueEntry[];
    playingEntries: QueueEntry[];
}

export function parseAppsScriptSnapshot(value: unknown): QueueSnapshot {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
        throw new Error('Apps Script response must be a JSON object');
    }

    const snapshot = value as Record<string, unknown>;
    if (typeof snapshot.isOpen !== 'boolean' || !Array.isArray(snapshot.entries)) {
        throw new Error('Apps Script response has an invalid queue shape');
    }
    if (snapshot.playingEntries !== undefined && !Array.isArray(snapshot.playingEntries)) {
        throw new Error('Apps Script response has an invalid playing queue');
    }

    return {
        isOpen: snapshot.isOpen,
        entries: parseEntries(snapshot.entries, 'entry'),
        playingEntries: parseEntries(snapshot.playingEntries ?? [], 'playing entry'),
    };
}

function parseEntries(values: unknown[], description: string): QueueEntry[] {
    return values.map((entry, index): QueueEntry => {
        if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) {
            throw new Error(`Apps Script response ${description} ${index + 1} must be an object`);
        }

        const record = entry as Record<string, unknown>;
        if (typeof record.chessUsername !== 'string' || !record.chessUsername.trim()) {
            throw new Error(`Apps Script response ${description} ${index + 1} has no Chess.com username`);
        }
        if (record.gameFormat !== undefined && typeof record.gameFormat !== 'string') {
            throw new Error(`Apps Script response ${description} ${index + 1} has an invalid game format`);
        }

        const gameFormat = typeof record.gameFormat === 'string' ? record.gameFormat.trim() : '';
        return gameFormat
            ? { chessUsername: record.chessUsername.trim(), gameFormat }
            : { chessUsername: record.chessUsername.trim() };
    });
}

interface HeaderNames {
    chessUsername: string;
    status: string;
    gameFormat: string;
}

function normalizedHeader(value: string): string {
    return value.trim().toLocaleLowerCase();
}

function requiredColumn(headers: string[], name: string): number {
    const index = headers.findIndex((header) => normalizedHeader(header) === normalizedHeader(name));
    if (index < 0) throw new Error(`Response sheet is missing the "${name}" column`);
    return index;
}

function requiredCell(row: string[] | undefined, index: number, description: string): string {
    const value = row?.[index]?.trim();
    if (!value) throw new Error(`${description} must contain OPEN or CLOSED`);
    return value;
}

export function parseQueueValues(
    responseValues: string[][],
    controlValues: string[][],
    headers: HeaderNames,
): QueueSnapshot {
    const [headerRow, ...rows] = responseValues;
    if (!headerRow) throw new Error('Response sheet does not contain a header row');

    const chessUsernameColumn = requiredColumn(headerRow, headers.chessUsername);
    const statusColumn = requiredColumn(headerRow, headers.status);
    const gameFormatColumn = headerRow.findIndex(
        (header) => normalizedHeader(header) === normalizedHeader(headers.gameFormat),
    );
    const controlValue = requiredCell(controlValues[0], 0, 'Queue control cell').toUpperCase();
    if (controlValue !== 'OPEN' && controlValue !== 'CLOSED') {
        throw new Error('Queue control cell must contain OPEN or CLOSED');
    }

    const entries: QueueEntry[] = [];
    const playingEntries: QueueEntry[] = [];
    for (const [index, row] of rows.entries()) {
        const chessUsername = row[chessUsernameColumn]?.trim() ?? '';
        if (!chessUsername) continue;

        const status = (row[statusColumn] ?? '').trim().toLocaleLowerCase();
        const gameFormat = gameFormatColumn < 0 ? '' : row[gameFormatColumn]?.trim() ?? '';
        const entry = gameFormat ? { chessUsername, gameFormat } : { chessUsername };
        if (status === '' || status === 'waiting') {
            entries.push(entry);
        } else if (status === 'playing') {
            playingEntries.push(entry);
        } else if (!['done', 'cleared', 'removed', 'duplicate'].includes(status)) {
            throw new Error(`Response row ${index + 2} has an unknown queue status: "${row[statusColumn]}"`);
        }
    }

    return { isOpen: controlValue === 'OPEN', entries, playingEntries };
}

function stringRows(values: unknown[][] | null | undefined): string[][] {
    return (values ?? []).map((row) => row.map((value) => {
        if (typeof value === 'string') return value;
        if (value === null || value === undefined) return '';
        return String(value);
    }));
}

let sheetsClient: sheets_v4.Sheets | undefined;

function getSheetsClient(): sheets_v4.Sheets {
    if (sheetsClient) return sheetsClient;
    if (!config.credentialsPath) {
        throw new Error('Set GOOGLE_APPLICATION_CREDENTIALS to your service-account JSON file');
    }
    if (!config.spreadsheetId) throw new Error('Set GOOGLE_SPREADSHEET_ID in your .env file');

    const keyFile = path.resolve(config.credentialsPath);
    if (!existsSync(keyFile)) throw new Error(`Google service-account file not found: ${keyFile}`);

    const auth = new google.auth.GoogleAuth({
        keyFile,
        scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    });
    sheetsClient = google.sheets({ version: 'v4', auth });
    return sheetsClient;
}

export async function loadQueueSnapshot(): Promise<QueueSnapshot> {
    if (config.demoMode) {
        return {
            isOpen: true,
            entries: [
                { chessUsername: 'ChessExample', gameFormat: 'Blitz 3+0' },
                { chessUsername: 'AnotherChessName', gameFormat: 'Blitz 5+0' },
            ],
            playingEntries: [{ chessUsername: 'PlayingExample', gameFormat: 'Rapid 10+0' }],
        };
    }

    if (config.appsScriptUrl) {
        const response = await fetch(config.appsScriptUrl, { cache: 'no-store' });
        if (!response.ok) throw new Error(`Apps Script request returned HTTP ${response.status}`);
        return parseAppsScriptSnapshot(await response.json());
    }

    if (!config.spreadsheetId) throw new Error('Set GOOGLE_SPREADSHEET_ID in your .env file');
    const result = await getSheetsClient().spreadsheets.values.batchGet({
        spreadsheetId: config.spreadsheetId,
        ranges: [config.responsesRange, config.queueControlRange],
    });
    const valueRanges = result.data.valueRanges ?? [];

    return parseQueueValues(
        stringRows(valueRanges[0]?.values),
        stringRows(valueRanges[1]?.values),
        {
            chessUsername: config.chessUsernameHeader,
            status: config.queueStatusHeader,
            gameFormat: config.gameFormatHeader,
        },
    );
}
