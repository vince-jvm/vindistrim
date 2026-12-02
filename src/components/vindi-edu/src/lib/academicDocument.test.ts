import { describe, expect, it } from 'vitest';
import {
  buildAcademicDocumentHtml,
  renderAcademicChartSvg,
  renderAcademicMarkdown,
  splitAcademicContent,
} from './academicDocument';

describe('academic document formatting', () => {
  it('renders valid chart blocks and preserves their data for exports', () => {
    const markdown = [
      '## Results',
      '',
      '```vindi-chart',
      '{"type":"bar","title":"Enrollment","xLabel":"Year","yLabel":"Students","data":[{"label":"2025","value":12}]}',
      '```',
    ].join('\n');

    const parts = splitAcademicContent(markdown);
    expect(parts).toHaveLength(2);
    expect(parts[1].type).toBe('chart');
    expect(renderAcademicChartSvg((parts[1] as Extract<typeof parts[number], { type: 'chart' }>).chart)).toContain('Enrollment');
    expect(buildAcademicDocumentHtml('Results', markdown)).toContain('<td>2025</td><td>12</td>');
  });

  it('escapes embedded HTML while formatting common academic Markdown', () => {
    const html = renderAcademicMarkdown('## Findings\n\n<script>alert(1)</script>\n\n**Key result**');
    expect(html).toContain('<h2>Findings</h2>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('<strong>Key result</strong>');
    expect(html).not.toContain('<script>');
  });

  it('rejects malformed chart data instead of creating a graph', () => {
    const parts = splitAcademicContent('```vindi-chart\n{"type":"bar","data":[{"label":"A","value":"not-number"}]}\n```');
    expect(parts).toHaveLength(1);
    expect(parts[0].type).toBe('text');
  });
});
