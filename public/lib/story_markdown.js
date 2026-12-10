/**
 * 故事花园公共 Markdown 安全解析与代码高亮工具
 * 依赖本地化 /vendor/marked.min.js 与可选的 /vendor/highlight.min.js
 */
(function (global) {
    'use strict';

    const SAFE_LINK_RE = /^(?:https?:|mailto:|\/(?!\/)|\.\/|\.\.\/|#)/i;
    const SAFE_IMAGE_RE = /^(?:https?:|\/(?!\/)|\.\/|\.\.\/|data:image\/(?:png|jpeg|jpg|gif|webp);base64,)/i;

    /**
     * 转义 HTML 特殊字符，防御 XSS 注入
     * @param {string} str
     * @returns {string}
     */
    function escapeHtml(str) {
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /**
     * 校验链接或图片地址是否在安全协议白名单内
     * @param {string} url
     * @param {RegExp} pattern
     * @returns {string | null}
     */
    function sanitizeUrl(url, pattern) {
        if (!url || typeof url !== 'string') return null;
        const trimmed = url.trim();
        if (!trimmed) return null;
        return pattern.test(trimmed) ? trimmed : null;
    }

    let configuredMarked = null;

    function getMarkedParser() {
        if (configuredMarked) return configuredMarked;
        if (!global.marked || typeof global.marked.Marked !== 'function') {
            return null;
        }

        const renderer = new global.marked.Renderer();

        // 转义原始 HTML 块与行内 HTML，避免 XSS
        renderer.html = function (html) {
            return escapeHtml(html);
        };

        renderer.link = function (href, title, text) {
            const safeHref = sanitizeUrl(href, SAFE_LINK_RE);
            if (!safeHref) return text || '';
            const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
            const isExternal = /^https?:/i.test(safeHref);
            const relAttr = isExternal ? ' target="_blank" rel="noopener noreferrer"' : '';
            return `<a href="${escapeHtml(safeHref)}"${titleAttr}${relAttr}>${text}</a>`;
        };

        renderer.image = function (href, title, text) {
            const safeSrc = sanitizeUrl(href, SAFE_IMAGE_RE);
            if (!safeSrc) return escapeHtml(text || '');
            const altAttr = escapeHtml(text || '');
            const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
            return `<img src="${escapeHtml(safeSrc)}" alt="${altAttr}"${titleAttr} loading="lazy">`;
        };

        configuredMarked = new global.marked.Marked({
            gfm: true,
            breaks: true,
            renderer
        });
        return configuredMarked;
    }

    /**
     * 将 Markdown 文本安全编译为 HTML
     * @param {string} md
     * @returns {string}
     */
    function parse(md) {
        if (!md) return '';
        const parser = getMarkedParser();
        if (parser) {
            return parser.parse(String(md));
        }
        // 极端降级路径（如 marked 脚本未就绪）
        return `<p>${escapeHtml(md).replace(/\r?\n/g, '<br>')}</p>`;
    }

    /**
     * 对渲染容器内的代码块执行语法高亮并增强任务列表样式
     * @param {HTMLElement | null} container
     */
    function enhance(container) {
        if (!container) return;

        container.querySelectorAll('pre code').forEach((block) => {
            if (global.hljs && typeof global.hljs.highlightElement === 'function') {
                if (!block.dataset.highlighted) {
                    global.hljs.highlightElement(block);
                }
            }
        });

        container.querySelectorAll('li > input[type="checkbox"]').forEach((checkbox) => {
            checkbox.disabled = true;
            const li = checkbox.parentElement;
            if (li) li.classList.add('task-list-item');
        });
    }

    /**
     * 根据当前页面 data-theme 同步 highlight.js 亮/暗配色样式表
     */
    function syncHighlightTheme() {
        const themeLink = document.getElementById('hljs-theme');
        if (!themeLink) return;
        const theme = document.documentElement.getAttribute('data-theme') || 'light';
        const targetHref = theme === 'dark'
            ? '/vendor/github-dark.min.css'
            : '/vendor/github.min.css';
        if (themeLink.getAttribute('href') !== targetHref) {
            themeLink.setAttribute('href', targetHref);
        }
    }

    // 初始化并在主题变化时同步代码高亮样式
    if (typeof document !== 'undefined') {
        syncHighlightTheme();
        const observer = new MutationObserver((mutations) => {
            for (const m of mutations) {
                if (m.attributeName === 'data-theme') {
                    syncHighlightTheme();
                    break;
                }
            }
        });
        observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ['data-theme']
        });
        global.addEventListener('theme-changed', syncHighlightTheme);
    }

    global.StoryMarkdown = {
        escapeHtml,
        parse,
        enhance,
        syncHighlightTheme
    };
})(typeof window !== 'undefined' ? window : globalThis);
