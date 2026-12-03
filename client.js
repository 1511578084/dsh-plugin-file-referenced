/**
 * DSH file-explorer sidebar (client half).
 *
 * Renders a collapsible workspace file tree docked at the right edge of the
 * left sidebar, reusing the `sidebar.files.tree` factory from
 * `@deepseek-ai/dsh-client-ui-sidebar-files`. Each row carries an "index"
 * button (the tree's `accessory` slot) that inserts an `@file` reference into
 * the current composer, exactly like picking a file from the `@` menu.
 */
window.__ModuleLoader__.load({
  id: 'dsh-file-referenced',
  factory(require) {
    const React = require('react');
    const { useState, useEffect, useLayoutEffect, useRef, useCallback } = React;
    const h = React.createElement;

    // --- Browser-safe helpers (mirror @deepseek-ai/dsh-file-reference/grammar
    // and @deepseek-ai/dsh-util-workspace-path so the plugin needs no runtime
    // imports beyond react). ---

    /** Strip the workspace root from an absolute path (display/mention only). */
    function relativizeToCwd(text, cwd) {
      if (!cwd) return text;
      const root = String(cwd).replace(/[/\\]+$/, '');
      if (root === '') return text;
      if (text.startsWith(root + '/') || text.startsWith(root + '\\')) return text.slice(root.length + 1);
      return text;
    }

    /**
     * Format an `@path` mention. `kind` 'directory' appends `/`; whitespace uses
     * the quoted `@"path"` grammar. Mirrors formatFileMention from the reference
     * package, with the directory case closed (kind 'file' + trailing slash) so
     * the inserted mention is a complete reference, not a drill-down.
     */
    function formatFileMention(relative, kind) {
      const path = kind === 'directory' ? relative + '/' : relative;
      if (/[\u0000-\u001f\u007f-\u009f"]/u.test(path)) return undefined;
      if (!/\s/u.test(path)) return '@' + path;
      return '@"' + path + '"';
    }

    /** Tree key of a workspace root: trailing separators dropped. */
    function treeRootOf(root) {
      return String(root).replace(/[/\\]+$/, '');
    }

    /** Absolute child path under a directory key. */
    function childPath(parent, name) {
      return String(parent).replace(/[/\\]+$/, '') + '/' + name;
    }

    /** Final path segment for the header title. */
    function lastSegment(path) {
      const trimmed = String(path).replace(/[/\\]+$/, '');
      const cut = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\')) + 1;
      return trimmed.slice(cut) || trimmed;
    }

    // --- Module-level bridge: the tree's `accessory` slot receives only
    // `{ entry }` and the factory's own seats, so the index button reads its
    // per-session facts and insertion face from here. ---
    const bridge = { cwd: undefined, getInputActions: undefined, t: undefined };

    /** The hover "index" button rendered beside each tree row. */
    function IndexButton(props) {
      const entry = props.entry;
      const kind = entry && entry.meta && entry.meta.kind;
      if (kind !== 'file' && kind !== 'directory') return null;

      const label = (bridge.t && bridge.t('index')) || '引用到聊天';

      const onClick = (event) => {
        event.stopPropagation();
        const cwd = bridge.cwd;
        const actions = bridge.getInputActions ? bridge.getInputActions() : undefined;
        if (!cwd || !actions) return;
        const relative = relativizeToCwd(entry.path, cwd);
        const mention = formatFileMention(relative, kind);
        if (!mention) return;
        const span = actions.captureInsertion();
        actions.insertText(mention + ' ', span);
      };

      return h('button', {
        type: 'button',
        className: 'fe-index-btn',
        title: label,
        'aria-label': label,
        onClick,
      }, '@');
    }

    /** Stable factory options: accessory = index button, no fallback content. */
    const TREE_OPTIONS = { slots: { accessory: IndexButton }, fallback: null };

    /** Injected stylesheet; theme tokens only, no literal colors. */
    const CSS = [
      '.fe-explorer{position:absolute;top:0;bottom:0;display:flex;}',
      '.fe-rail{width:28px;height:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;background:var(--dsw-alias-bg-layer-1);border:0.5px solid var(--dsw-alias-border-l2);border-left:none;border-radius:0 8px 8px 0;color:var(--dsw-alias-label-secondary);cursor:pointer;}',
      '.fe-rail:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}',
      '.fe-panel{position:relative;height:100%;box-sizing:border-box;display:flex;flex-direction:row;background:var(--dsw-alias-bg-layer-1);border-right:0.5px solid var(--dsw-alias-border-l2);}',
      '.fe-content{flex:1;min-width:0;display:flex;flex-direction:column;}',
      '.fe-header{display:flex;align-items:center;padding:10px 12px;border-bottom:0.5px solid var(--dsw-alias-border-l2);}',
      '.fe-title{flex:1;min-width:0;font-size:12px;line-height:16px;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      '.fe-collapse-rail{flex:none;width:20px;display:flex;align-items:center;justify-content:center;border-left:0.5px solid var(--dsw-alias-border-l2);}',
      '.fe-collapse{display:flex;align-items:center;justify-content:center;width:16px;height:24px;padding:0;background:none;border:none;border-radius:4px;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:14px;line-height:1;}',
      '.fe-collapse:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}',
      '.fe-body{flex:1;min-height:0;overflow:auto;padding:4px 0;}',
      '.fe-resize{flex:none;width:6px;cursor:col-resize;touch-action:none;background:transparent;}',
      '.fe-resize:hover{background:var(--dsw-alias-interactive-bg-hover);}',
      '.fe-index-btn{opacity:0;pointer-events:none;margin-left:auto;padding:0 6px;height:20px;background:none;border:none;border-radius:4px;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:18px;cursor:pointer;transition:opacity 0.12s ease;}',
      '.fe-panel [data-files-entry]:hover .fe-index-btn,.fe-panel [data-files-entry] .fe-index-btn:focus-visible{opacity:1;pointer-events:auto;}',
      '.fe-index-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary);}',
    ].join('\n');

    /** The docked, collapsible file-explorer panel. */
    function ExplorerPanel(props) {
      const { useSessions, renderFactorySlot, listDir } = props;

      const sessions = useSessions((s) => s);
      const mainId = sessions && sessions.ids
        ? sessions.ids.find((id) => {
          const summary = sessions.byId[id];
          return summary && summary.retainedBy && summary.retainedBy.mainView > 0;
        })
        : undefined;
      const cwd = mainId != null && sessions.byId[mainId] ? sessions.byId[mainId].cwd : undefined;
      const sessionId = mainId;

      const [open, setOpen] = useState(() => {
        try { return window.localStorage.getItem('dsh-file-explorer.open') === '1'; }
        catch { return false; }
      });
      const [levels, setLevels] = useState({});
      const [expanded, setExpanded] = useState([]);
      const [left, setLeft] = useState(0);
      const [top, setTop] = useState(0);
      const [width, setWidth] = useState(() => {
        try {
          const stored = parseInt(window.localStorage.getItem('dsh-file-explorer.width'), 10);
          return Number.isFinite(stored) && stored >= 160 && stored <= 520 ? stored : 260;
        } catch { return 260; }
      });
      const drag = useRef(null);
      const loadController = useRef(null);

      // Keep the accessory's per-session facts current for click handling.
      bridge.cwd = cwd;

      // Dock below the conversation header and at the left sidebar's right
      // edge. `left` reads the frame's first grid track (sidebar | center |
      // rightbar); `top` reads the conversation header's bottom edge so the
      // panel never covers the chat's top chrome.
      useLayoutEffect(() => {
        const overlay = document.querySelector('[data-shell-overlay]');
        const frame = overlay ? overlay.parentElement : null;
        if (!frame) return;
        const measure = () => {
          const cols = getComputedStyle(frame).gridTemplateColumns;
          const width = parseFloat(cols.split(' ')[0]);
          if (!Number.isNaN(width)) setLeft(width);

          const frameTop = frame.getBoundingClientRect().top;
          const tabs = frame.querySelector('[data-conversation-tabs]');
          const corner = frame.querySelector('[data-conversation-header-corner]');
          const anchor = tabs || corner;
          if (anchor) setTop(anchor.getBoundingClientRect().bottom - frameTop + 6);
        };
        measure();
        const observers = [];
        if (typeof ResizeObserver === 'function') {
          const addObserver = (node) => {
            if (!node) return;
            const observer = new ResizeObserver(measure);
            observer.observe(node);
            observers.push(observer);
          };
          addObserver(frame);
          addObserver(frame.querySelector('[data-conversation-content]'));
          // The header can change height without resizing the frame (title wrap,
          // tab row appearing), so follow its own boxes too.
          addObserver(frame.querySelector('[data-conversation-tabs]'));
          addObserver(frame.querySelector('[data-conversation-header-corner]'));
        } else {
          window.addEventListener('resize', measure);
          observers.push({ disconnect: () => window.removeEventListener('resize', measure) });
        }
        // Re-measure once the header's first paint settles.
        const raf = requestAnimationFrame(measure);
        return () => {
          cancelAnimationFrame(raf);
          observers.forEach((observer) => observer.disconnect());
        };
      }, [sessionId, cwd]);

      const loadLevel = useCallback(async (sid, path, signal) => {
        setLevels((prev) => ({ ...prev, [path]: { status: 'loading' } }));
        try {
          const result = await listDir(sid, path, signal);
          if (result && result.ok) {
            setLevels((prev) => ({ ...prev, [path]: {
              status: 'ready',
              entries: result.value.entries,
              truncated: result.value.truncated === true,
            } }));
          } else {
            const message = (result && result.error && result.error.message) || 'list failed';
            setLevels((prev) => ({ ...prev, [path]: { status: 'error', error: message } }));
          }
        } catch (error) {
          if (signal && signal.aborted) return;
          setLevels((prev) => ({ ...prev, [path]: {
            status: 'error',
            error: String((error && error.message) || error),
          } }));
        }
      }, [listDir]);

      // Reset and load the root whenever the main session / workspace changes.
      useEffect(() => {
        const controller = new AbortController();
        loadController.current = controller;
        setLevels({});
        setExpanded([]);
        if (cwd) {
          const root = treeRootOf(cwd);
          setExpanded([root]);
          loadLevel(sessionId, root, controller.signal);
        }
        return () => { controller.abort(); };
      }, [sessionId, cwd, loadLevel]);

      if (!cwd) return null;

      const root = treeRootOf(cwd);

      // Flatten every ready listing into the tree's entry format.
      const entries = [];
      for (const dirPath of Object.keys(levels)) {
        const level = levels[dirPath];
        if (!level || level.status !== 'ready') continue;
        for (const entry of level.entries) {
          entries.push({ path: childPath(dirPath, entry.name), name: entry.name, meta: { kind: entry.type } });
        }
      }

      // Directory states: loading / failure / truncated, keyed by tree key.
      const directories = {};
      for (const path of expanded) directories[path] = { loading: true };
      for (const dirPath of Object.keys(levels)) {
        const level = levels[dirPath];
        const key = dirPath === root ? treeRootOf(root) : dirPath;
        if (level.status === 'loading') directories[key] = { loading: true };
        else if (level.status === 'error') directories[key] = { failure: level.error };
        else {
          const state = {};
          if (level.truncated) state.truncated = true;
          directories[key] = state;
        }
      }

      const toggle = (entry, expand) => {
        const path = entry.path;
        if (expand) {
          setExpanded((prev) => (prev.includes(path) ? prev : [...prev, path]));
          const level = levels[path];
          if (!level || (level.status !== 'ready' && level.status !== 'loading')) {
            const controller = loadController.current;
            loadLevel(sessionId, path, controller ? controller.signal : undefined);
          }
        } else {
          setExpanded((prev) => prev.filter((p) => p !== path));
        }
      };

      const treeInput = {
        root,
        entries,
        expanded,
        directories,
        onToggle: toggle,
        onOpen: () => {},
      };

      const clampWidth = (value) => Math.min(520, Math.max(160, Math.round(value)));
      const startResize = (event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        drag.current = { startX: event.clientX, startWidth: width };
        event.currentTarget.setPointerCapture(event.pointerId);
      };
      const moveResize = (event) => {
        if (!drag.current) return;
        setWidth(clampWidth(drag.current.startWidth + (event.clientX - drag.current.startX)));
      };
      const endResize = (event) => {
        if (!drag.current) return;
        const next = clampWidth(drag.current.startWidth + (event.clientX - drag.current.startX));
        setWidth(next);
        drag.current = null;
        try { window.localStorage.setItem('dsh-file-explorer.width', String(next)); } catch {}
        if (event.currentTarget.hasPointerCapture && event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      };
      const cancelResize = () => { drag.current = null; };

      const collapseLabel = (bridge.t && bridge.t('collapse')) || '收起';

      const panel = open
        ? h('div', { className: 'fe-panel', style: { width: width + 'px' } },
          h('div', { className: 'fe-content' },
            h('div', { className: 'fe-header' },
              h('span', { className: 'fe-title', title: cwd }, lastSegment(cwd)),
            ),
            h('div', { className: 'fe-body' },
              renderFactorySlot('sidebar.files.tree', treeInput, TREE_OPTIONS),
            ),
          ),
          h('div', { className: 'fe-collapse-rail' },
            h('button', {
              type: 'button',
              className: 'fe-collapse',
              title: collapseLabel,
              'aria-label': collapseLabel,
              onClick: () => { setOpen(false); },
            }, '\u2039'),
          ),
          h('div', {
            className: 'fe-resize',
            onPointerDown: startResize,
            onPointerMove: moveResize,
            onPointerUp: endResize,
            onPointerCancel: cancelResize,
            onLostPointerCapture: cancelResize,
          }),
        )
        : h('button', {
          type: 'button',
          className: 'fe-rail',
          title: (bridge.t && bridge.t('expand')) || '展开文件目录',
          'aria-label': (bridge.t && bridge.t('expand')) || '展开文件目录',
          onClick: () => { setOpen(true); },
        }, h('span', { 'aria-hidden': 'true' }, '\u2630'));

      return h('div', { className: 'fe-explorer', style: { left: left + 'px', top: top + 'px' } }, panel);
    }

    return {
      inject: ['slots', 'remote', 'remote.workspaceFiles', 'uiSession', 'locale'],
      apply(ctx) {
        const NS = 'fileExplorer';
        ctx.effect(() => ctx.locale.register(NS, {
          zh: { index: '引用到聊天', expand: '展开文件目录', collapse: '收起' },
          en: { index: 'Reference in chat', expand: 'Expand file explorer', collapse: 'Collapse' },
        }), 'file-explorer: locale');
        const t = ctx.locale.bind(NS);

        const getInputActions = () => {
          try {
            const binding = ctx.uiSession.adapter.current.getSnapshot();
            return binding && binding.props && binding.props.inputActions;
          } catch {
            return undefined;
          }
        };
        const listDir = (sessionId, path, signal) => ctx.remote.workspaceFiles.list(sessionId, path, signal);

        bridge.getInputActions = getInputActions;
        bridge.t = t;

        ctx.effect(() => {
          const style = document.createElement('style');
          style.setAttribute('data-file-explorer', '');
          style.textContent = CSS;
          document.head.appendChild(style);
          return () => { style.remove(); };
        }, 'file-explorer: stylesheet');

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'dsh-file-referenced',
          order: 50,
          inject: () => ({ listDir, getInputActions, t }),
        }, ExplorerPanel));
      },
    };
  },
});
