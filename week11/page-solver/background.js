// Created: 2026-11-12 10:34:13
chrome.action.onClicked.addListener((tab) => {
  chrome.windows.create({
    url: chrome.runtime.getURL(`reader.html?tab=${tab.id}`),
    type: "popup", width: 620, height: 860,
  });
});

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === "loading") {
    chrome.action.setBadgeText({tabId, text: ""}).catch(() => {});
    chrome.action.setTitle({tabId, title: "클릭해서 페이지 읽고 정답 확인"}).catch(() => {});
  }
});
