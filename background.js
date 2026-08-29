chrome.action.onClicked.addListener(async (tab) => {
    if (tab.url.startsWith('chrome://') || tab.url.startsWith('https://chrome.google.com')) return;

    try {
        await chrome.tabs.sendMessage(tab.id, { action: 'toggle-inspector' });
    } catch (err) {
        // Soft injection if script missing
        try {
            await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content.js'] });
            await chrome.scripting.insertCSS({ target: { tabId: tab.id }, files: ['inspector.css'] });
            setTimeout(() => chrome.tabs.sendMessage(tab.id, { action: 'toggle-inspector' }), 200)
        } catch (e) {}
    }
});