document.addEventListener('click', async event => {
  const format = event.target.dataset.format;
  if (!format) return;
  try {
    const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
    if (!/^https:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\//.test(tab.url || '')) {
      throw Error('Google スプレッドシートを開いてください。');
    }
    await chrome.scripting.executeScript({target: {tabId: tab.id}, files: ['export.js']});
    await chrome.scripting.executeScript({
      target: {tabId: tab.id}, func: format => globalThis.startRangeExport(format), args: [format]
    });
    window.close();
  } catch (error) {
    document.querySelector('[role=status]').textContent = error.message;
  }
});
