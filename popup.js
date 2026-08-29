document.addEventListener('DOMContentLoaded', async () => {
    const toggle = document.getElementById('power-toggle');

    // Get current tab info
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // Ask content script for current status
    if (tab) {
        chrome.tabs.sendMessage(tab.id, { action: 'get-status' }, (response) => {
            if (response && response.inspecting !== undefined) {
                toggle.checked = response.inspecting;
            }
        });
    }

    toggle.addEventListener('change', () => {
        chrome.tabs.sendMessage(tab.id, { 
            action: 'toggle-inspector', 
            forceState: toggle.checked 
        });
    });
});