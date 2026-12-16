/* ChatGPT Chat Manager — print / Save as PDF view */
'use strict';

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function inlineMarkdown(raw) {
  let text = escapeHtml(String(raw == null ? '' : raw));
  const tokens = [];

  const stash = (html) => {
    tokens.push(html);
    return `\u0002T${tokens.length - 1}\u0002`;
  };

  text = text.replace(/`([^`\n]+)`/g, (_, code) => stash(`<code>${code}</code>`));
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) =>
    stash(`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`),
  );

  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  text = text.replace(/~~([^~\n]+)~~/g, '<s>$1</s>');
  text = text.replace(/(^|[\s(])\*([^*\n]+)\*(?=$|[\s).,!?:;])/g, '$1<em>$2</em>');
  text = text.replace(/(^|[\s(])_([^_\n]+)_(?=$|[\s).,!?:;])/g, '$1<em>$2</em>');

  return text.replace(/\u0002T(\d+)\u0002/g, (_, index) => tokens[Number(index)] || '');
}

function renderMarkdown(source) {
  const input = String(source == null ? '' : source)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');

  const blocks = [];
  const withoutFences = input.replace(/```([A-Za-z0-9_+#.-]*)[ \t]*\n([\s\S]*?)```/g, (_, lang, code) => {
    const safeLang = lang && /^[A-Za-z0-9_+#.-]+$/.test(lang) ? lang.toLowerCase() : '';
    const cls = safeLang ? ` class="language-${safeLang}"` : '';
    blocks.push(`<pre><code${cls}>${escapeHtml(code.replace(/\n$/, ''))}</code></pre>`);
    return `\n\u0000BLOCK${blocks.length - 1}\u0000\n`;
  });

  const lines = withoutFences.split('\n');
  const out = [];
  let i = 0;

  const splitRow = (row) =>
    row
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim());

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    const blockToken = trimmed.match(/^\u0000BLOCK(\d+)\u0000$/);
    if (blockToken) {
      out.push(blocks[Number(blockToken[1])]);
      i++;
      continue;
    }
    if (!trimmed) {
      i++;
      continue;
    }

    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      out.push('<hr>');
      i++;
      continue;
    }

    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      const level = Math.min(6, heading[1].length + 2);
      out.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
      i++;
      continue;
    }

    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])
    ) {
      const headers = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      const head = headers.map((cell) => `<th>${inlineMarkdown(cell)}</th>`).join('');
      const body = rows
        .map(
          (row) =>
            `<tr>${headers.map((_, col) => `<td>${inlineMarkdown(row[col] || '')}</td>`).join('')}</tr>`,
        )
        .join('');
      out.push(`<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`);
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quote.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      out.push(`<blockquote><p>${quote.map((q) => inlineMarkdown(q)).join('<br>')}</p></blockquote>`);
      continue;
    }

    if (/^\s*([-*+]|\d+\.)\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const tag = ordered ? 'ol' : 'ul';
      let html = `<${tag}>`;
      while (i < lines.length) {
        const item = lines[i].match(/^\s*([-*+]|\d+\.)\s+(.*)$/);
        if (!item) break;
        const itemOrdered = /^\d+\.$/.test(item[1]);
        if (itemOrdered !== ordered) break;
        html += `<li>${inlineMarkdown(item[2])}</li>`;
        i++;
      }
      html += `</${tag}>`;
      out.push(html);
      continue;
    }

    const para = [line];
    i++;
    while (i < lines.length) {
      const next = lines[i];
      const nextTrimmed = next.trim();
      if (!nextTrimmed) break;
      if (/^\u0000BLOCK\d+\u0000$/.test(nextTrimmed)) break;
      if (/^(#{1,6})\s+/.test(nextTrimmed)) break;
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(nextTrimmed)) break;
      if (/^>\s?/.test(next)) break;
      if (/^\s*([-*+]|\d+\.)\s+/.test(next)) break;
      if (
        nextTrimmed.includes('|') &&
        i + 1 < lines.length &&
        /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])
      ) {
        break;
      }
      para.push(next);
      i++;
    }
    out.push(`<p>${para.map((part) => inlineMarkdown(part)).join('<br>')}</p>`);
  }

  return out.join('\n');
}

function renderConversation(payload) {
  const title = payload.title || 'Untitled chat';
  document.title = `${title} — ChatGPT Chat Manager`;

  const exported = payload.exportedAt ? new Date(payload.exportedAt) : new Date();
  const dateText = Number.isNaN(exported.getTime())
    ? ''
    : exported.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

  const meta = [];
  if (dateText) meta.push(`<span>${escapeHtml(dateText)}</span>`);
  if (payload.projectName) meta.push(`<span>${escapeHtml(payload.projectName)}</span>`);
  if (payload.sourceUrl) {
    meta.push(
      `<span><a href="${escapeHtml(payload.sourceUrl)}" target="_blank" rel="noopener noreferrer">Open in ChatGPT</a></span>`,
    );
  }

  const messages = (Array.isArray(payload.messages) ? payload.messages : [])
    .map((message) => {
      const role = message.role === 'user' ? 'user' : 'assistant';
      const label = role === 'user' ? 'You' : 'ChatGPT';
      let body;
      if (message.contentType === 'code') {
        const language =
          message.language && /^[A-Za-z0-9_+#.-]+$/.test(message.language)
            ? ` class="language-${message.language.toLowerCase()}"`
            : '';
        body = `<pre><code${language}>${escapeHtml(message.text || '')}</code></pre>`;
      } else {
        body = renderMarkdown(message.text || '');
      }
      return `<article class="message ${role}">
        <header class="message-head"><span class="message-role">${label}</span></header>
        <div class="message-body">${body}</div>
      </article>`;
    })
    .join('\n');

  return `<header class="doc-head">
      <p class="eyebrow">ChatGPT Chat Manager · Export</p>
      <h1>${escapeHtml(title)}</h1>
      <div class="doc-meta">${meta.join('<span class="dot">·</span>')}</div>
    </header>
    <section class="transcript">${messages}</section>
    <footer class="doc-foot">Exported locally from ChatGPT. Not affiliated with OpenAI.</footer>`;
}

function showPrintError(doc, message) {
  if (!doc) return;
  doc.innerHTML = `<div class="doc-error"><h1>Export data unavailable</h1><p>${escapeHtml(
    message || 'Open a chat from Chat Manager and choose Export again.',
  )}</p></div>`;
}

function bootPrintView() {
  const doc = document.getElementById('doc');
  const toolbar = document.getElementById('toolbar');
  const printBtn = document.getElementById('printBtn');
  const closeBtn = document.getElementById('closeBtn');

  const token = decodeURIComponent((location.hash || '').replace(/^#/, ''));
  if (!token || typeof BroadcastChannel !== 'function') {
    showPrintError(doc, 'Open a chat from Chat Manager and choose Export again. This print view only works from the extension.');
    return;
  }

  let channel;
  try {
    channel = new BroadcastChannel(`chat-manager-print-${token}`);
  } catch {
    showPrintError(doc);
    return;
  }

  let rendered = false;
  let attempts = 0;
  let retry = 0;

  channel.onmessage = (event) => {
    const data = event.data;
    if (!data || data.type !== 'data' || !data.payload || rendered) return;
    rendered = true;
    clearInterval(retry);
    document.title = `${data.payload.title || 'Untitled chat'} — ChatGPT Chat Manager`;
    doc.innerHTML = renderConversation(data.payload);
    toolbar.hidden = false;
    document.body.classList.add('ready');
    setTimeout(() => {
      try {
        window.print();
      } catch {
        // The toolbar button remains available.
      }
    }, 450);
  };

  retry = setInterval(() => {
    if (rendered) {
      clearInterval(retry);
      return;
    }
    attempts++;
    if (attempts > 24) {
      clearInterval(retry);
      showPrintError(doc);
      return;
    }
    channel.postMessage({ type: 'ready' });
  }, 250);

  channel.postMessage({ type: 'ready' });

  printBtn.addEventListener('click', () => window.print());
  closeBtn.addEventListener('click', () => {
    try {
      if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.getCurrent) {
        chrome.tabs
          .getCurrent()
          .then((tab) => {
            if (tab && tab.id != null) chrome.tabs.remove(tab.id);
            else window.close();
          })
          .catch(() => window.close());
        return;
      }
    } catch {
      // Fall through.
    }
    window.close();
  });
  window.addEventListener('beforeunload', () => {
    try {
      channel.close();
    } catch {
      // Ignore.
    }
  });
}

if (typeof document !== 'undefined' && document.getElementById && document.getElementById('doc')) {
  bootPrintView();
}
