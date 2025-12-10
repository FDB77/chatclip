// ChatClip v1.0 – simple background

// アイコンクリック → content.js を注入
chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id || !tab.url) return;

  const isChatGPT =
    tab.url.startsWith("https://chatgpt.com") ||
    tab.url.startsWith("https://chat.openai.com");

  if (!isChatGPT) {
    console.warn("ChatClip: This tab is not a ChatGPT page.");
    return;
  }

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"]
    });
  } catch (e) {
    console.error("ChatClip: failed to inject content script", e);
  }
});

// content.js からのメッセージを受け取ってダウンロード
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "CHATCLIP_SAVE_MD") return;

  const { markdown, title } = message.payload || {};
  if (!markdown) {
    console.warn("ChatClip: empty markdown.");
    return;
  }

  // 設定からサブフォルダ名取得（デフォルト chatclip）
  chrome.storage.sync.get({ subfolder: "chatclip" }, (items) => {
    const subfolder = (items.subfolder || "chatclip").trim() || "chatclip";

    const now = new Date();

    // YYYY-MM-DD
    const datePart = now.toISOString().slice(0, 10);

    const baseTitle =
      (title || "chatgpt-conversation")
        .toString()
        .normalize("NFKD")
        .replace(/[^\w\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-")
        .toLowerCase()
        .slice(0, 60) || "chatgpt-conversation";

    // HHMM（日本時間にする？ → まずはローカル時刻系でOK）
    const hours = String(now.getHours()).padStart(2, "0");
    const minutes = String(now.getMinutes()).padStart(2, "0");
    const timePart = `${hours}${minutes}`;

// ファイル名に日付＋時刻を付与
const filename = `${subfolder}/${datePart}-${timePart}-${baseTitle}.md`;

    // ★ Blobではなく data:URL にする（シンプルで確実）
    const dataUrl =
      "data:text/markdown;charset=utf-8," + encodeURIComponent(markdown);

    chrome.downloads.download(
      {
        url: dataUrl,
        filename,
        saveAs: false
      },
      (downloadId) => {
        if (chrome.runtime.lastError) {
          console.error("ChatClip: download error", chrome.runtime.lastError);
        } else {
          console.log("ChatClip: download started", downloadId);
        }
      }
    );
  });
});
