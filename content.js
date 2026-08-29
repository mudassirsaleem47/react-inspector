let inspecting = false;
let highlightBox = null;
let detailPanel = null;
let isDragging = false;
let startX, startY, initialX, initialY;
let hoverTimer = null;

// Cleanup logic
function cleanup() {
    try {
        const oldPanel = document.getElementById('react-pro-panel');
        const oldHighlight = document.getElementById('react-pro-highlight');
        if (oldPanel) oldPanel.remove();
        if (oldHighlight) oldHighlight.remove();
    } catch(e) {}
}
if (document.body) cleanup();

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === 'toggle-inspector') {
        const targetState = request.forceState !== undefined ? request.forceState : !inspecting;
        if (targetState !== inspecting) toggleInspector();
    } else if (request.action === 'get-status') {
        sendResponse({ inspecting: inspecting });
    }
    return true;
});

window.addEventListener('keydown', (e) => {
    if (e.altKey && e.shiftKey && e.code === 'KeyI') toggleInspector();
});

function toggleInspector() {
    initInspector();
    if (inspecting) stopInspecting();
    else startInspecting();
}

function initInspector() {
    if (!document.body) return;
    highlightBox = document.getElementById('react-pro-highlight');
    detailPanel = document.getElementById('react-pro-panel');

    if (!highlightBox) {
        highlightBox = document.createElement('div');
        highlightBox.id = 'react-pro-highlight';
        document.body.appendChild(highlightBox);
    }

    if (!detailPanel) {
        detailPanel = document.createElement('div');
        detailPanel.id = 'react-pro-panel';
        detailPanel.style.cssText = 'display:none; position:fixed; z-index:2147483647 !important; top:20px; right:20px;';
        
        detailPanel.innerHTML = `
            <div class="panel-header" id="panel-drag-header">
                <span class="panel-title">React Pro Inspector</span>
                <div class="header-actions">
                    <label class="switch">
                        <input type="checkbox" id="panel-power-toggle">
                        <span class="slider"></span>
                    </label>
                    <button id="close-panel">✕</button>
                </div>
            </div>
            <div id="panel-content">
                <div class="placeholder">Hover over components to inspect</div>
            </div>
        `;
        document.body.appendChild(detailPanel);

        document.getElementById('panel-power-toggle').onchange = (e) => {
            if (e.target.checked) startInspecting();
            else stopInspecting();
        };

        detailPanel.addEventListener('click', (e) => {
            if (e.target.id === 'close-panel') {
                stopInspecting();
                detailPanel.style.display = 'none';
            }
        });

        makeDraggable(detailPanel, document.getElementById('panel-drag-header'));
    }
}

function makeDraggable(el, header) {
    if (!header) return;
    header.onmousedown = (e) => {
        if (e.target.tagName === 'INPUT' || e.target.id === 'close-panel') return;
        isDragging = true;
        header.style.cursor = 'grabbing';
        startX = e.clientX;
        startY = e.clientY;
        const rect = el.getBoundingClientRect();
        initialX = rect.left;
        initialY = rect.top;

        const onMouseMove = (me) => {
            if (!isDragging) return;
            el.style.left = (initialX + (me.clientX - startX)) + 'px';
            el.style.top = (initialY + (me.clientY - startY)) + 'px';
            el.style.right = 'auto';
        };

        const onMouseUp = () => {
            isDragging = false;
            header.style.cursor = 'grab';
            document.removeEventListener('mousemove', onMouseMove);
            document.removeEventListener('mouseup', onMouseUp);
        };

        document.addEventListener('mousemove', onMouseMove);
        document.addEventListener('mouseup', onMouseUp);
    };
}

function startInspecting() {
    inspecting = true;
    if (document.body) document.body.style.cursor = 'crosshair';
    const toggle = document.getElementById('panel-power-toggle');
    if (toggle) toggle.checked = true;
}

function stopInspecting() {
    inspecting = false;
    if (document.body) document.body.style.cursor = 'default';
    if (highlightBox) highlightBox.style.display = 'none';
    const toggle = document.getElementById('panel-power-toggle');
    if (toggle) toggle.checked = false;
}

function handleMouseMove(e) {
    if (!inspecting || isDragging || !highlightBox || !document.body) return;
    
    if (detailPanel && detailPanel.contains(e.target)) {
        highlightBox.style.display = 'none';
        document.body.style.cursor = 'default';
        return;
    }
    
    const target = e.target;
    if (!target || target.id === 'react-pro-highlight') return;

    // Highlight
    const rect = target.getBoundingClientRect();
    highlightBox.style.display = 'block';
    highlightBox.style.width = rect.width + 'px';
    highlightBox.style.height = rect.height + 'px';
    highlightBox.style.top = rect.top + window.scrollY + 'px';
    highlightBox.style.left = rect.left + window.scrollX + 'px';

    // Hover-based Data Fetching (Debounced)
    clearTimeout(hoverTimer);
    hoverTimer = setTimeout(() => {
        if (inspecting && !isDragging) {
            window.postMessage({ type: 'GET_REACT_DATA', x: e.clientX, y: e.clientY }, '*');
        }
    }, 150);
}

// Click is now PASSIVE
function handleClick(e) {
    if (detailPanel?.contains(e.target)) return;
}

window.addEventListener('mousemove', handleMouseMove);
window.addEventListener('mousedown', handleClick, true);

window.addEventListener('message', (event) => {
    if (event.data.type === 'REACT_DATA_RESPONSE') showDetails(event.data);
});

function showDetails(data, filter = '') {
    initInspector();
    if (!detailPanel || !document.body) return;
    detailPanel.style.display = 'flex';
    const content = document.getElementById('panel-content');
    if (!content) return;

    const hierarchyTreeHtml = data.hierarchy?.map((h, i) => `
        <div class="tree-node" style="margin-left: ${i * 12}px">
            <span class="tree-branch">└─</span>
            <span class="tree-label">${h.name}</span>
        </div>
    `).join('') || '';

    const renderData = (obj) => {
        if (!obj || typeof obj !== 'object') return '<div class="empty">None</div>';
        const entries = Object.entries(obj).filter(([key]) => key.toLowerCase().includes(filter.toLowerCase()));
        return entries.map(([key, val]) => `
            <div class="prop-item">
                <span class="prop-key">${key}</span>
                <span class="prop-val">${typeof val === 'object' ? (Array.isArray(val) ? 'Array' : '{...}') : val}</span>
            </div>
        `).join('') || '<div class="empty">No matches</div>';
    };

    content.innerHTML = `
        <div class="section-title">Hierarchy Tree</div>
        <div class="tree-view" id="hierarchy-tree-container">${hierarchyTreeHtml}</div>
        <div class="comp-header">
            <div class="comp-name">${data.name || 'Unknown'}</div>
            <button id="log-console-btn">Console</button>
        </div>
        <div class="actions-row">
            <input type="text" id="prop-search" placeholder="Filter props..." value="${filter}">
        </div>
        <div class="section-title">Properties</div>
        <div class="props-list">${renderData(data.props)}</div>
        <div class="state-title section-title">Hooks State</div>
        <div class="state-list">${renderData(data.state)}</div>
    `;

    initScrollDrag(document.getElementById('hierarchy-tree-container'));

    const searchInput = document.getElementById('prop-search');
    if (searchInput) {
        if (filter) searchInput.focus();
        searchInput.oninput = (e) => showDetails(data, e.target.value);
    }
    const logBtn = document.getElementById('log-console-btn');
    if (logBtn) {
        logBtn.onclick = () => {
            window.postMessage({ type: 'LOG_TO_CONSOLE' }, '*');
            logBtn.innerText = 'Sent!';
            setTimeout(() => logBtn.innerText = 'Console', 1500);
        };
    }
}

function initScrollDrag(el) {
    if (!el) return;
    let isPannerDown = false;
    let scrollStartX, scrollLeft, scrollStartY, scrollTop;
    el.addEventListener('mousedown', (e) => {
        isPannerDown = true;
        scrollStartX = e.pageX - el.offsetLeft;
        scrollStartY = e.pageY - el.offsetTop;
        scrollLeft = el.scrollLeft;
        scrollTop = el.scrollTop;
    });
    el.addEventListener('mouseup', () => isPannerDown = false);
    el.addEventListener('mousemove', (e) => {
        if (!isPannerDown) return;
        const x = e.pageX - el.offsetLeft;
        const y = e.pageY - el.offsetTop;
        el.scrollLeft = scrollLeft - (x - scrollStartX) * 2;
        el.scrollTop = scrollTop - (y - scrollStartY) * 2;
    });
}

// Auto-Front: Ensure panel stays on top when page structure changes (modals/portals)
const observer = new MutationObserver(() => {
    if (detailPanel && document.body && document.body.lastElementChild !== detailPanel) {
        if (detailPanel.style.display !== 'none') {
            document.body.appendChild(detailPanel);
        }
    }
});
if (document.body) observer.observe(document.body, { childList: true });

const script = document.createElement('script');
script.src = chrome.runtime.getURL('inject.js');
(document.head || document.documentElement).appendChild(script);