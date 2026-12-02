export interface AcademicChartPoint {
  label: string;
  value: number;
}

export interface AcademicChart {
  type: 'bar' | 'line';
  title: string;
  xLabel: string;
  yLabel: string;
  data: AcademicChartPoint[];
}

export interface AcademicDocumentImage {
  name: string;
  src: string;
}

export type AcademicContentPart =
  | { type: 'text'; content: string }
  | { type: 'chart'; chart: AcademicChart };

const escapeHtml = (value: string) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const escapeXml = escapeHtml;

function parseChart(value: string): AcademicChart | null {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const chart = parsed as Record<string, unknown>;
    if (chart.type !== 'bar' && chart.type !== 'line') return null;
    if (!Array.isArray(chart.data) || chart.data.length === 0 || chart.data.length > 16) return null;

    const data = chart.data.map((point): AcademicChartPoint | null => {
      if (!point || typeof point !== 'object' || Array.isArray(point)) return null;
      const item = point as Record<string, unknown>;
      if (typeof item.label !== 'string' || typeof item.value !== 'number' || !Number.isFinite(item.value)) return null;
      return { label: item.label.slice(0, 60), value: item.value };
    });
    if (data.some((point) => point === null)) return null;

    return {
      type: chart.type,
      title: typeof chart.title === 'string' ? chart.title.slice(0, 140) : 'Data visualization',
      xLabel: typeof chart.xLabel === 'string' ? chart.xLabel.slice(0, 80) : '',
      yLabel: typeof chart.yLabel === 'string' ? chart.yLabel.slice(0, 80) : '',
      data: data as AcademicChartPoint[],
    };
  } catch {
    return null;
  }
}

export function splitAcademicContent(content: string): AcademicContentPart[] {
  const parts: AcademicContentPart[] = [];
  const chartBlock = /```vindi-chart\s*\r?\n([\s\S]*?)```/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = chartBlock.exec(content)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: content.slice(lastIndex, match.index) });
    }
    const chart = parseChart(match[1].trim());
    if (chart) parts.push({ type: 'chart', chart });
    else parts.push({ type: 'text', content: match[0] });
    lastIndex = chartBlock.lastIndex;
  }

  if (lastIndex < content.length) {
    parts.push({ type: 'text', content: content.slice(lastIndex) });
  }

  return parts.length ? parts : [{ type: 'text', content }];
}

export function renderAcademicChartSvg(chart: AcademicChart): string {
  const width = 760;
  const height = 400;
  const left = 150;
  const right = 42;
  const top = 72;
  const bottom = 78;
  const plotWidth = width - left - right;
  const plotHeight = height - top - bottom;
  const maxValue = Math.max(...chart.data.map((point) => point.value), 0);
  const minValue = chart.type === 'line' ? Math.min(...chart.data.map((point) => point.value), 0) : 0;
  const range = maxValue - minValue || 1;
  const axis = `<line x1="${left}" y1="${top}" x2="${left}" y2="${top + plotHeight}" stroke="#64748b"/><line x1="${left}" y1="${top + plotHeight}" x2="${left + plotWidth}" y2="${top + plotHeight}" stroke="#64748b"/>`;
  const title = `<text x="${width / 2}" y="32" text-anchor="middle" class="chart-title">${escapeXml(chart.title)}</text>`;
  const yLabel = chart.yLabel
    ? `<text x="24" y="${top + plotHeight / 2}" text-anchor="middle" transform="rotate(-90 24 ${top + plotHeight / 2})" class="chart-label">${escapeXml(chart.yLabel)}</text>`
    : '';
  const xLabel = chart.xLabel
    ? `<text x="${left + plotWidth / 2}" y="${height - 12}" text-anchor="middle" class="chart-label">${escapeXml(chart.xLabel)}</text>`
    : '';

  let graph = '';
  if (chart.type === 'bar') {
    const rowHeight = plotHeight / chart.data.length;
    graph = chart.data.map((point, index) => {
      const y = top + index * rowHeight + rowHeight * 0.18;
      const barHeight = rowHeight * 0.62;
      const barWidth = Math.max(0, ((point.value - minValue) / range) * plotWidth);
      return `<text x="${left - 10}" y="${y + barHeight * 0.72}" text-anchor="end" class="chart-label">${escapeXml(point.label)}</text><rect x="${left}" y="${y}" width="${barWidth}" height="${barHeight}" rx="5" fill="#8b5cf6"/><text x="${Math.min(left + barWidth + 8, width - right)}" y="${y + barHeight * 0.72}" class="chart-value">${escapeXml(String(point.value))}</text>`;
    }).join('');
  } else {
    const points = chart.data.map((point, index) => {
      const x = left + (chart.data.length === 1 ? plotWidth / 2 : (index / (chart.data.length - 1)) * plotWidth);
      const y = top + plotHeight - ((point.value - minValue) / range) * plotHeight;
      return { ...point, x, y };
    });
    graph = `<polyline points="${points.map((point) => `${point.x},${point.y}`).join(' ')}" fill="none" stroke="#8b5cf6" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
      + points.map((point) => `<circle cx="${point.x}" cy="${point.y}" r="5" fill="#c4b5fd"/><text x="${point.x}" y="${Math.min(point.y + 24, top + plotHeight + 20)}" text-anchor="middle" class="chart-label">${escapeXml(point.label)}</text><text x="${point.x}" y="${Math.max(point.y - 12, top - 4)}" text-anchor="middle" class="chart-value">${escapeXml(String(point.value))}</text>`).join('');
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${escapeXml(chart.title)}" viewBox="0 0 ${width} ${height}" class="academic-chart"><style>.chart-title{font:600 19px Arial,sans-serif;fill:#0f172a}.chart-label{font:13px Arial,sans-serif;fill:#334155}.chart-value{font:12px Arial,sans-serif;fill:#475569}</style>${title}${axis}${yLabel}${xLabel}${graph}</svg>`;
}

function inlineMarkdown(value: string): string {
  return escapeHtml(value)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\$\$([\s\S]+?)\$\$/g, '<span class="math-display">$1</span>')
    .replace(/\$([^$\n]+)\$/g, '<span class="math-inline">$1</span>');
}

export function renderAcademicMarkdown(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const output: string[] = [];
  let paragraph: string[] = [];
  let list: 'ul' | 'ol' | null = null;
  let code: string[] | null = null;
  let tableRows: string[][] | null = null;

  const flushParagraph = () => {
    if (!paragraph.length) return;
    output.push(`<p>${paragraph.map(inlineMarkdown).join('<br>')}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (list) output.push(`</${list}>`);
    list = null;
  };
  const flushTable = () => {
    if (!tableRows?.length) return;
    const [header, ...rows] = tableRows;
    output.push(`<table><thead><tr>${header.map((cell) => `<th>${inlineMarkdown(cell)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${header.map((_, index) => `<td>${inlineMarkdown(row[index] || '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    tableRows = null;
  };
  const splitTableRow = (line: string) => line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());

  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.trim().startsWith('```')) {
      flushParagraph();
      flushList();
      flushTable();
      if (code) {
        output.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
        code = null;
      } else {
        code = [];
      }
      continue;
    }
    if (code) {
      code.push(line);
      continue;
    }

    const nextLine = lines[index + 1] || '';
    if (line.includes('|') && /^\s*\|?[\s:|-]+\|?\s*$/.test(nextLine) && nextLine.includes('-')) {
      flushParagraph();
      flushList();
      flushTable();
      tableRows = [splitTableRow(line)];
      index += 1;
      continue;
    }
    if (tableRows && line.includes('|')) {
      tableRows.push(splitTableRow(line));
      continue;
    }
    if (tableRows) flushTable();

    const heading = /^(#{1,6})\s+(.+)$/.exec(line);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      output.push(`<h${level}>${inlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }
    if (/^\s*(---+|___+|\*\*\*+)\s*$/.test(line)) {
      flushParagraph();
      flushList();
      output.push('<hr>');
      continue;
    }
    const unorderedItem = /^\s*[-*+]\s+(.+)$/.exec(line);
    const orderedItem = /^\s*\d+[.)]\s+(.+)$/.exec(line);
    if (unorderedItem || orderedItem) {
      flushParagraph();
      const nextList = unorderedItem ? 'ul' : 'ol';
      if (list !== nextList) {
        flushList();
        list = nextList;
        output.push(`<${list}>`);
      }
      output.push(`<li>${inlineMarkdown((unorderedItem || orderedItem)![1])}</li>`);
      continue;
    }
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }
    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  flushTable();
  if (code) output.push(`<pre><code>${escapeHtml(code.join('\n'))}</code></pre>`);
  return output.join('\n');
}

const safeImageSource = (source: string) =>
  /^https:\/\//i.test(source) || /^data:image\/(?:png|jpeg|webp);base64,/i.test(source);

function documentBody(content: string, images: AcademicDocumentImage[]): string {
  const contentHtml = splitAcademicContent(content).map((part) => {
    if (part.type === 'text') return renderAcademicMarkdown(part.content);
    const rows = part.chart.data.map((point) => `<tr><td>${escapeHtml(point.label)}</td><td>${escapeHtml(String(point.value))}</td></tr>`).join('');
    return `<figure>${renderAcademicChartSvg(part.chart)}<figcaption>${escapeHtml(part.chart.title)}</figcaption><table><thead><tr><th>Category</th><th>Value</th></tr></thead><tbody>${rows}</tbody></table></figure>`;
  }).join('\n');
  const imageHtml = images.filter((image) => safeImageSource(image.src)).map((image) => (
    `<figure class="image-figure"><img src="${escapeHtml(image.src)}" alt="${escapeHtml(image.name)}"><figcaption>${escapeHtml(image.name)}</figcaption></figure>`
  )).join('\n');

  return `${contentHtml}${imageHtml ? `<h2>Figures and supplied images</h2>${imageHtml}` : ''}`;
}

export function buildAcademicDocumentHtml(
  title: string,
  content: string,
  images: AcademicDocumentImage[] = [],
): string {
  const safeTitle = escapeHtml(title || 'Academic document');
  const body = documentBody(content, images);
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>${safeTitle}</title>
<style>
@page{size:auto;margin:22mm 20mm}body{font:11pt/1.6 Georgia,"Times New Roman",serif;color:#172033;max-width:850px;margin:32px auto;padding:0 28px}
h1,h2,h3,h4{font-family:Arial,sans-serif;line-height:1.25;color:#111827;margin:1.5em 0 .55em}h1{font-size:24pt;margin-top:0}h2{font-size:17pt}h3{font-size:13pt}p{margin:.65em 0}ul,ol{padding-left:1.6em}li{margin:.3em 0}table{border-collapse:collapse;width:100%;margin:1em 0;font:10pt Arial,sans-serif}th,td{border:1px solid #cbd5e1;padding:7px;text-align:left}th{background:#f1f5f9}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#f1f5f9;padding:12px;border-radius:6px}code,.math-inline,.math-display{font-family:"Cambria Math",serif;background:#f8fafc;padding:2px 4px}.math-display{display:block;text-align:center;padding:12px;margin:1em 0;font-size:13pt}figure{margin:1.5em 0;page-break-inside:avoid}figcaption{text-align:center;color:#475569;font:10pt Arial,sans-serif;margin-top:8px}.academic-chart{display:block;width:100%;height:auto;max-height:420px}.image-figure img{display:block;max-width:100%;max-height:680px;margin:auto}hr{border:0;border-top:1px solid #cbd5e1;margin:1.5em 0}
@media print{body{max-width:none;margin:0;padding:0}a{color:inherit;text-decoration:none}}
</style></head><body><h1>${safeTitle}</h1>${body}</body></html>`;
}

function safeFileName(value: string): string {
  return (value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80) || 'academic-document');
}

export function exportAcademicDocument(
  format: 'doc' | 'pdf',
  title: string,
  content: string,
  images: AcademicDocumentImage[] = [],
): void {
  const html = buildAcademicDocumentHtml(title, content, images);
  if (format === 'doc') {
    const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeFileName(title)}.doc`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  const printWindow = window.open('', '_blank');
  if (!printWindow) throw new Error('Allow pop-ups to open the PDF export window.');
  printWindow.document.open();
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.addEventListener('load', () => {
    window.setTimeout(() => printWindow.print(), 300);
  }, { once: true });
}
