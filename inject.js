(function() {
    window.addEventListener('message', function(event) {
        if (event.data.type === 'GET_REACT_DATA') {
            const target = document.elementFromPoint(event.data.x, event.data.y);
            if (!target) return;

            const fiber = getFiber(target);
            if (fiber) {
                const data = {
                    type: 'REACT_DATA_RESPONSE',
                    name: getParentUserComponent(fiber), // Get parent "User" component
                    props: cleanData(fiber.memoizedProps),
                    state: extractState(fiber),
                    hierarchy: getHierarchy(fiber)
                };
                window.__LAST_INSPECTED_FIBER__ = fiber;
                window.postMessage(data, '*');
            }
        } else if (event.data.type === 'LOG_TO_CONSOLE') {
            const fiber = window.__LAST_INSPECTED_FIBER__;
            if (fiber) {
                console.log('⚛️ React Details:', { fiber, props: fiber.memoizedProps, state: fiber.memoizedState });
            }
        }
    });

    function getFiber(el) {
        const key = Object.keys(el).find(k => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$'));
        return el[key];
    }

    // Deep search for the parent User Component
    function getParentUserComponent(fiber) {
        let curr = fiber;
        
        // Agar click kisi div/span par hay, to uske parent se check shuru karein
        if (typeof curr.type === 'string') curr = curr.return;

        let fallbackName = getComponentName(fiber);

        while (curr) {
            const name = getComponentName(curr);
            const isTag = typeof curr.type === 'string';
            
            if (!isTag && name !== 'Unknown') {
                // Ignore small minified names (c1, t) aur generic library stuff
                const isMinified = name.length <= 2;
                const isGeneric = /Provider$|Context$|Router$|Link$|Route$|Motion|Transition|Portal/.test(name);
                
                if (!isMinified && !isGeneric) {
                    return name; // Mil gaya aap ka banaya hua component!
                }
                
                // Agar readable hay lekin generic Provider hay, to isay fallback ke liye yaad rakhein
                if (!isMinified) fallbackName = name;
            }
            curr = curr.return;
        }
        return fallbackName;
    }

    function getHierarchy(fiber) {
        const path = [];
        let curr = fiber;
        while (curr) {
            const name = getComponentName(curr);
            if (name !== 'Unknown' && name.length > 2 && /^[A-Z]/.test(name)) {
                path.unshift({ name });
            }
            curr = curr.return;
        }
        return path;
    }

    function getComponentName(fiber) {
        if (!fiber) return 'Unknown';
        const type = fiber.type;
        if (!type) return 'Unknown';
        if (typeof type === 'string') return type;
        if (typeof type === 'function') return type.displayName || type.name || 'Anonymous';
        if (type.$$typeof) {
             const str = type.$$typeof.toString();
             if (str.includes('react.memo')) return getComponentName({ type: type.type });
             if (str.includes('react.forward_ref')) {
                 return type.render?.displayName || type.render?.name || 'ForwardRef';
             }
        }
        return 'Unknown';
    }

    function extractState(fiber) {
        let state = {};
        let curr = fiber.memoizedState;
        let index = 0;
        while (curr && curr.hasOwnProperty('memoizedState')) {
            state[`Hook ${index}`] = cleanData(curr.memoizedState);
            curr = curr.next;
            index++;
        }
        return Object.keys(state).length > 0 ? state : null;
    }

    function cleanData(data, depth = 0) {
        if (depth > 1) return '{...}';
        if (data === null || data === undefined) return data;
        if (data instanceof Node) return `<${data.nodeName.toLowerCase()}>`;
        if (typeof data === 'function') return 'ƒ()';
        if (typeof data !== 'object') return data;
        
        const cleaned = Array.isArray(data) ? [] : {};
        try {
            Object.keys(data).forEach(key => {
                if (['children', '_owner', '$$typeof'].includes(key)) return;
                const val = data[key];
                if (val instanceof Node) cleaned[key] = `<${val.nodeName.toLowerCase()}>`;
                else if (typeof val === 'function') cleaned[key] = 'ƒ()';
                else if (val !== null && typeof val === 'object') cleaned[key] = '{...}';
                else cleaned[key] = val;
            });
        } catch(e) { return '[Error]'; }
        return cleaned;
    }
})();