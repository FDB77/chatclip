const BLOCKED_TAGS = new Set(['BUTTON', 'SVG', 'ASIDE']);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== 'CAPTURE_CHAT') {
    return;
  }

  try {
    const payload = captureLatestExchange();
    sendResponse({ ok: true, ...payload });
  } catch (error) {
    sendResponse({ ok: false, error: error?.message || String(error) });
  }

  return true;
});

function captureLatestExchange() {
  const roleNodes = Array.from(document.querySelectorAll('[data-message-author-role]'));
  if (!roleNodes.length) {
    throw new Error('会話が見つかりません。ページを再読み込みしてください。');
  }

  const messages = roleNodes
    .map((node) => {
      const role = node.getAttribute('data-message-author-role');
      if (!role || (role !== 'user' && role !== 'assistant')) {
        return null;
      }

      const contentNode =
        node.querySelector('[data-testid="conversation-turn-markdown"]') ||
        node.querySelector('[data-testid="markdown"]') ||
        node;

      if (!contentNode) return null;

      const markdown = normalizeMarkdown(extractMarkdown(contentNode));
      const plain = contentNode.innerText?.trim();

      if (!markdown || !plain) return null;
      return { role, markdown, plain };
    })
    .filter(Boolean);

  if (!messages.length) {
    throw new Error('メッセージの抽出に失敗しました。');
  }

  const lastAssistantIndex = findLastIndex(messages, (item) => item.role === 'assistant');
  if (lastAssistantIndex === -1) {
    throw new Error('アシスタントのメッセージが見つかりません。');
  }

  const lastUserIndex = findLastIndex(messages.slice(0, lastAssistantIndex), (item) => item.role === 'user');
  if (lastUserIndex === -1) {
    throw new Error('直前のユーザーメッセージが見つかりません。');
  }

  const userMessage = messages[lastUserIndex];
  const assistantMessage = messages[lastAssistantIndex];
  const capturedAt = new Date().toLocaleString();

  const markdown = [
    '# ChatGPT Clip',
    `- Captured: ${capturedAt}`,
    '',
    '## User',
    userMessage.markdown,
    '',
    '## Assistant',
    assistantMessage.markdown
  ]
    .filter(Boolean)
    .join('\n');

  const preview = userMessage.plain.split(/\s+/).slice(0, 5).join(' ').trim();

  return {
    markdown,
    userPreview: preview || 'chatclip'
  };
}

function extractMarkdown(root) {
  if (!root) return '';
  return Array.from(root.childNodes)
    .map((node) => nodeToMarkdown(node))
    .join('')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function nodeToMarkdown(node) {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return '';
  }

  const tag = node.tagName;
  if (BLOCKED_TAGS.has(tag)) {
    return '';
  }

  if (tag === 'BR') {
    return '\n';
  }

  if (tag === 'P') {
    return collectChildren(node) + '\n\n';
  }

  if (tag === 'PRE') {
    const code = node.textContent.replace(/\n{3,}/g, '\n\n').trimEnd();
    const langMatch = node.querySelector('code')?.className?.match(/language-(\w+)/i);
    const lang = langMatch ? langMatch[1] : '';
    return `\n\n\`\`\`${lang}\n${code}\n\`\`\`\n\n`;
  }

  if (tag === 'CODE') {
    if (node.parentElement?.tagName === 'PRE') {
      return node.textContent;
    }
    return `\`${node.textContent}\``;
  }

  if (tag === 'LI') {
    const parentTag = node.parentElement?.tagName;
    const prefix = parentTag === 'OL'
      ? `${Array.prototype.indexOf.call(node.parentElement.children, node) + 1}. `
      : '- ';
    return `${prefix}${collectChildren(node)}\n`;
  }

  if (tag === 'UL' || tag === 'OL') {
    return Array.from(node.children)
      .map((child) => nodeToMarkdown(child))
      .join('') + '\n';
  }

  if (/^H[1-6]$/.test(tag)) {
    const level = Number(tag[1]);
    return `${'#'.repeat(level)} ${collectChildren(node)}\n\n`;
  }

  return collectChildren(node);
}

function collectChildren(element) {
  return Array.from(element.childNodes)
    .map((child) => nodeToMarkdown(child))
    .join('');
}

function findLastIndex(array, predicate) {
  for (let i = array.length - 1; i >= 0; i -= 1) {
    if (predicate(array[i], i, array)) {
      return i;
    }
  }
  return -1;
}

function normalizeMarkdown(text) {
  return text.replace(/[ \t]+\n/g, '\n').trim();
}
