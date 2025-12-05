const COMMAND_NAME = 'save-chatclip';

chrome.action.onClicked.addListener(async (tab) => {
  if (tab?.id) {
    await captureAndSave(tab.id, tab.url);
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== COMMAND_NAME) return;
  const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (activeTab?.id) {
    await captureAndSave(activeTab.id, activeTab.url);
  }
});

async function captureAndSave(tabId, url) {
  if (!url || !url.startsWith('https://chat.openai.com')) {
    console.warn('ChatClip: active tab is not a ChatGPT conversation.');
    return;
  }

  try {
    const response = await captureFromTab(tabId);
    if (!response?.ok) {
      throw new Error(response?.error || 'Failed to capture conversation');
    }

    const filename = buildFilename(response.userPreview);
    await chrome.downloads.download({
      url: `data:text/markdown;charset=utf-8,${encodeURIComponent(response.markdown)}`,
      filename,
      saveAs: false
    });
  } catch (error) {
    console.error('ChatClip capture failed:', error);
  }
}

function buildFilename(userPreview = 'chatclip') {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  const stamp = [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate())
  ].join('') + '-' + [pad(now.getHours()), pad(now.getMinutes()), pad(now.getSeconds())].join('');
  const slug = userPreview
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'chatclip';
  return `${slug}-${stamp}.md`;
}

function sendCaptureRequest(tabId) {
  return new Promise((resolve, reject) => {
    chrome.tabs.sendMessage(tabId, { type: 'CAPTURE_CHAT' }, (response) => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message));
        return;
      }
      resolve(response);
    });
  });
}

async function captureFromTab(tabId) {
  try {
    return await sendCaptureRequest(tabId);
  } catch (error) {
    const message = error?.message || '';
    if (!/receiving end|establish connection/i.test(message)) {
      throw error;
    }

    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['src/content.js']
    });

    return sendCaptureRequest(tabId);
  }
}
