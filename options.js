const DEFAULT_SETTINGS = {
  subfolder: "chatclip"
};

function loadOptions() {
  chrome.storage.sync.get(DEFAULT_SETTINGS, (items) => {
    document.getElementById("subfolder").value = items.subfolder || "";
  });
}

function saveOptions() {
  const input = document.getElementById("subfolder");
  const raw = (input.value || "").trim();
  const subfolder = raw || DEFAULT_SETTINGS.subfolder;

  chrome.storage.sync.set({ subfolder }, () => {
    const status = document.getElementById("status");
    status.textContent = "保存しました。";
    setTimeout(() => {
      status.textContent = "";
    }, 1500);
  });
}

document.addEventListener("DOMContentLoaded", loadOptions);
document.getElementById("save").addEventListener("click", saveOptions);
