const refreshSeconds = Number(new URLSearchParams(location.search).get('refresh')) || 15;
const refreshDelay = Math.min(60, Math.max(5, refreshSeconds)) * 1000;
const requestedTheme = new URLSearchParams(location.search).get('theme');
const theme = ['metal', 'ocean'].includes(requestedTheme) ? requestedTheme : 'metal';

const themeLink = document.getElementById('theme');
const statusElement = document.getElementById('queue-status');
const listElement = document.getElementById('queue-list');
const updatedElement = document.getElementById('last-updated');
let hasLoaded = false;

themeLink.href = `/themes/${theme}.css`;

function renderEntries(entries, playingEntries) {
    const displayEntries = [
        ...playingEntries.map((entry) => ({ entry, isPlaying: true })),
        ...entries.map((entry) => ({ entry, isPlaying: false })),
    ];
    const fragment = document.createDocumentFragment();
    if (displayEntries.length === 0) {
        const empty = document.createElement('li');
        empty.className = 'queue-empty';
        empty.textContent = 'Nobody is waiting';
        fragment.append(empty);
    } else {
        for (const { entry, isPlaying } of displayEntries) {
            const item = document.createElement('li');
            item.className = isPlaying ? 'queue-entry queue-entry-playing' : 'queue-entry';

            const chessUsername = document.createElement('span');
            chessUsername.className = 'chess-username';
            chessUsername.textContent = entry.chessUsername;

            item.append(chessUsername);
            if (isPlaying) {
                const badge = document.createElement('span');
                badge.className = 'playing-badge';
                badge.textContent = 'Playing';
                item.append(badge);
            }
            if (typeof entry.gameFormat === 'string' && entry.gameFormat.trim()) {
                const gameFormat = document.createElement('span');
                gameFormat.className = 'game-format';
                gameFormat.textContent = entry.gameFormat;
                item.append(gameFormat);
            }
            fragment.append(item);
        }
    }
    listElement.replaceChildren(fragment);
}

async function refreshQueue() {
    try {
        const response = await fetch('/api/queue', { cache: 'no-store' });
        if (!response.ok) throw new Error(`Queue request returned HTTP ${response.status}`);

        const snapshot = await response.json();
        if (typeof snapshot.isOpen !== 'boolean' || !Array.isArray(snapshot.entries)
            || (snapshot.playingEntries !== undefined && !Array.isArray(snapshot.playingEntries))) {
            throw new Error('Queue response has an invalid shape');
        }

        const playingEntries = snapshot.playingEntries ?? [];
        renderEntries(snapshot.entries, playingEntries);
        statusElement.textContent = snapshot.isOpen ? 'Open' : 'Closed';
        statusElement.dataset.state = snapshot.isOpen ? 'open' : 'closed';
        updatedElement.textContent = `Updated ${new Date().toLocaleTimeString()}`;
        hasLoaded = true;
    } catch (error) {
        console.error('Unable to refresh the queue overlay:', error);
        statusElement.textContent = hasLoaded ? 'Update unavailable' : 'Feed unavailable';
        statusElement.dataset.state = 'error';
        if (!hasLoaded) {
            const message = document.createElement('li');
            message.className = 'queue-empty';
            message.textContent = 'Check the local app and Google Sheets setup';
            listElement.replaceChildren(message);
        }
    } finally {
        window.setTimeout(refreshQueue, refreshDelay);
    }
}

void refreshQueue();
