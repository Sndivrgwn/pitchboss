// Runs synchronously after initial HTML load and BEFORE React hydration begins.
// Cleans up DOM attributes injected by browser security/antivirus extensions
// (e.g. Bitdefender's `bis_skin_checked="1"`, `bis_register`) so React hydration stays clean.
try {
  if (typeof document !== 'undefined') {
    const EXT_ATTRS = ['bis_skin_checked', 'bis_register', 'data-bis-config'];

    const stripExtensionAttrs = (root: ParentNode) => {
      for (const attr of EXT_ATTRS) {
        const nodes = root.querySelectorAll?.(`[${attr}]`);
        if (nodes) {
          for (let i = 0; i < nodes.length; i++) {
            nodes[i].removeAttribute(attr);
          }
        }
      }
    };

    stripExtensionAttrs(document);

    // Guard against async extension mutations during the initial hydration window (~1.5s)
    const observer = new MutationObserver((mutations) => {
      for (const m of mutations) {
        if (m.type === 'attributes' && m.attributeName && EXT_ATTRS.includes(m.attributeName)) {
          (m.target as Element).removeAttribute(m.attributeName);
        } else if (m.type === 'childList' && m.addedNodes.length > 0) {
          for (let i = 0; i < m.addedNodes.length; i++) {
            const node = m.addedNodes[i];
            if (node.nodeType === 1) {
              const el = node as Element;
              for (const attr of EXT_ATTRS) {
                if (el.hasAttribute(attr)) el.removeAttribute(attr);
              }
              stripExtensionAttrs(el);
            }
          }
        }
      }
    });

    if (document.documentElement) {
      observer.observe(document.documentElement, {
        attributes: true,
        attributeFilter: EXT_ATTRS,
        childList: true,
        subtree: true,
      });
      setTimeout(() => observer.disconnect(), 1800);
    }
  }
} catch {
  // Never block hydration if DOM inspection fails
}
