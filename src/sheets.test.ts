import test from 'node:test';
import assert from 'node:assert/strict';
import { parseAppsScriptSnapshot, parseQueueValues } from './sheets.js';

const headers = {
    chessUsername: 'Chess.com username',
    status: 'Queue Status',
    gameFormat: 'Preferred game format',
};

test('Apps Script response is validated and only queue fields are kept', () => {
    const snapshot = parseAppsScriptSnapshot({
        isOpen: true,
        entries: [
            { chessUsername: ' ChessOne ', gameFormat: ' Blitz 3+0 ', email: 'private@example.com' },
            { chessUsername: 'ChessTwo', email: 'private@example.com' },
        ],
        playingEntries: [{ chessUsername: 'ChessPlaying', gameFormat: 'Rapid 10+0' }],
        email: 'private@example.com',
    });

    assert.deepEqual(snapshot, {
        isOpen: true,
        entries: [
            { chessUsername: 'ChessOne', gameFormat: 'Blitz 3+0' },
            { chessUsername: 'ChessTwo' },
        ],
        playingEntries: [{ chessUsername: 'ChessPlaying', gameFormat: 'Rapid 10+0' }],
    });
});

test('invalid Apps Script response data fails explicitly', () => {
    assert.throws(() => parseAppsScriptSnapshot({ isOpen: 'yes', entries: [] }), /invalid queue shape/);
    assert.throws(() => parseAppsScriptSnapshot({
        isOpen: true,
        entries: [{ chessUsername: 'ChessOne', gameFormat: 3 }],
    }), /invalid game format/);
    assert.throws(() => parseAppsScriptSnapshot({
        isOpen: true,
        entries: [],
        playingEntries: 'ChessOne',
    }), /invalid playing queue/);
});

test('blank and waiting statuses are shown in source order with game formats', () => {
    const snapshot = parseQueueValues(
        [
            ['Timestamp', headers.chessUsername, headers.gameFormat, headers.status],
            ['2026-01-01 10:00', 'ChessOne', 'Blitz 3+0', ''],
            ['2026-01-01 10:01', 'ChessTwo', 'Blitz 5+0', 'Waiting'],
            ['', '', '', ''],
        ],
        [['OPEN']],
        headers,
    );

    assert.deepEqual(snapshot, {
        isOpen: true,
        entries: [
            { chessUsername: 'ChessOne', gameFormat: 'Blitz 3+0' },
            { chessUsername: 'ChessTwo', gameFormat: 'Blitz 5+0' },
        ],
        playingEntries: [],
    });
});

test('playing entries are separate from waiting and completed rows stay hidden', () => {
    const snapshot = parseQueueValues(
        [
            [headers.chessUsername, headers.gameFormat, headers.status],
            ['ChessOne', 'Blitz 3+0', 'Playing'],
            ['ChessTwo', 'Blitz 5+0', 'Cleared'],
            ['ChessThree', '', 'Waiting'],
        ],
        [['CLOSED']],
        headers,
    );

    assert.deepEqual(snapshot, {
        isOpen: false,
        entries: [{ chessUsername: 'ChessThree' }],
        playingEntries: [{ chessUsername: 'ChessOne', gameFormat: 'Blitz 3+0' }],
    });
});

test('older response sheets without a game-format column remain supported', () => {
    const snapshot = parseQueueValues(
        [
            [headers.chessUsername, headers.status],
            ['ChessOne', 'Waiting'],
        ],
        [['OPEN']],
        headers,
    );

    assert.deepEqual(snapshot.entries, [{ chessUsername: 'ChessOne' }]);
    assert.deepEqual(snapshot.playingEntries, []);
});

test('invalid queue controls and missing response columns fail explicitly', () => {
    assert.throws(() => parseQueueValues(
        [[headers.chessUsername, headers.gameFormat, headers.status]],
        [['PAUSED']],
        headers,
    ), /must contain OPEN or CLOSED/);

    assert.throws(() => parseQueueValues(
        [['Timestamp', headers.gameFormat, headers.status]],
        [['OPEN']],
        headers,
    ), /missing the "Chess.com username" column/);
});

test('unknown statuses are reported', () => {
    assert.throws(() => parseQueueValues(
        [
            [headers.chessUsername, headers.gameFormat, headers.status],
            ['ChessOne', 'Blitz 3+0', 'Waiting-ish'],
        ],
        [['OPEN']],
        headers,
    ), /unknown queue status/);
});
