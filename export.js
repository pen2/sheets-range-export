(() => {
  function readCells(data) {
    const html = data.getData('text/html');
    if (html) {
      // A template is inert, including images and other external resources.
      const template = document.createElement('template');
      template.innerHTML = html;
      const table = template.content.querySelector('table');
      if (table && table.rows.length) {
        return Array.from(table.rows, row => Array.from(row.cells, cell => {
          const copy = cell.cloneNode(true);
          for (const br of copy.querySelectorAll('br')) br.replaceWith('\n');
          return copy.textContent;
        }));
      }
    }
    const plain = data.getData('text/plain');
    if (!plain) return null;
    // Sheets plain-text copies use tab delimiters and quote multiline fields.
    const rows = [];
    let row = [], value = '', quoted = false, atStart = true, endedRow = false;
    for (let i = 0; i < plain.length; i++) {
      const ch = plain[i];
      endedRow = false;
      if (quoted) {
        if (ch !== '"') value += ch;
        else if (plain[i + 1] === '"') { value += '"'; i++; }
        else quoted = false;
      } else if (ch === '"' && atStart) {
        quoted = true;
      } else if (ch === '\t' || ch === '\r' || ch === '\n') {
        row.push(value); value = ''; atStart = true;
        if (ch !== '\t') {
          if (ch === '\r' && plain[i + 1] === '\n') i++;
          rows.push(row); row = []; endedRow = true;
        }
        continue;
      } else value += ch;
      atStart = false;
    }
    if (!endedRow) { row.push(value); rows.push(row); }
    return rows;
  }

  function serialize(rows, format) {
    const separator = format === 'csv' ? ',' : '\t';
    return rows.map(row => row.map(value =>
      value.includes(separator) || /["\r\n]/.test(value)
        ? '"' + value.replaceAll('"', '""') + '"' : value
    ).join(separator)).join('\r\n') + '\r\n';
  }

  globalThis.startRangeExport = format => {
    globalThis.cancelRangeExport?.();
    const controller = new AbortController();
    const host = document.createElement('div');
    const close = () => { controller.abort(); host.remove(); };
    globalThis.cancelRangeExport = close;
    const title = document.querySelector('input.docs-title-input')?.value ||
      document.title.replace(/\s*[-–—]\s*Google (Sheets|スプレッドシート).*$/, '');
    const range = document.querySelector('#t-name-box')?.value || '';
    if (range.includes(',')) { alert('連続したセル範囲を1つ選択してください。'); return; }
    function save(data) {
      const cells = readCells(data);
      if (!cells?.length) return false;
      const header = cells[0][0]?.trim();
      const label = cells[0].length === 1 && header && (!range || /^[A-Z]+1(?::|$)/i.test(range))
        ? header : range || 'selection';
      const clean = s => Array.from(s.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim()).slice(0, 60).join('') || 'selection';
      const type = format === 'csv' ? 'text/csv' : 'text/tab-separated-values';
      const blob = new Blob(['\uFEFF', serialize(cells, format)], {type: type + ';charset=utf-8'});
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url; link.download = clean(title) + '_' + clean(label) + '.' + format;
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      close();
      return true;
    }
    // Only use the payload of a new Sheets copy event. Never read an old clipboard.
    let saved = false;
    const onCopy = event => {
      if (event.clipboardData && !saved) saved = save(event.clipboardData);
    };
    window.addEventListener('copy', onCopy, {signal: controller.signal});
    try { document.execCommand('copy'); } catch { /* Use the native copy command below. */ }
    if (saved) return;

    host.style.cssText = 'position:fixed;right:20px;bottom:30px;z-index:2147483647';
    const panel = host.attachShadow({mode: 'closed'});
    panel.innerHTML = '<style>section{background:white;color:#172d21;border:1px solid #abbab1;border-radius:8px;padding:16px;width:290px;box-shadow:0 3px 18px #0003;font:14px/1.55 system-ui}p{margin:8px 0}textarea{box-sizing:border-box;width:100%;height:40px}button{float:right}</style><section><button>閉じる</button><strong></strong><p>選択したセルを ⌘C（Windows は Ctrl+C）でコピーしてください。</p><p>保存が始まらない場合は、コピー後に下の欄へ貼り付けてください。</p><textarea aria-label="選択セルの貼り付け欄" placeholder="ここに貼り付け"></textarea></section>';
    panel.querySelector('strong').textContent = format.toUpperCase() + ' で保存';
    panel.querySelector('button').onclick = close;
    panel.querySelector('textarea').onpaste = event => {
      event.preventDefault();
      if (!save(event.clipboardData)) panel.querySelector('p').textContent = 'セルをコピーしてから貼り付けてください。';
    };
    document.body.append(host);
  };
})();
