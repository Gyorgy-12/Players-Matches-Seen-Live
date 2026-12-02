// Use the original player export's em dash for missing table data.
// Ignore layout cells, intentional zeroes, and cells with real values.
export function normalizeMissingCells(html) {
  return html.replace(/(<td\b[^>]*\bdata-label="[^"]+"[^>]*>)([\s\S]*?)(<\/td>)/g,
    (cell, open, contents, close) => {
      if (/<(?:img|svg|input|button|a)\b/i.test(contents)) return cell;
      const visible = contents.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;/g, ' ').trim();
      return /^(?:[-–—]|&[mn]dash;)?$/.test(visible) ? open + '—' + close : cell;
    });
}
