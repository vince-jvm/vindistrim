import React from 'react';

// Lightweight markdown renderer for AI output
export default function Markdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const elements: React.ReactNode[] = [];
  let listItems: string[] = [];

  const flushList = (key: string) => {
    if (listItems.length) {
      elements.push(
        <ul key={key} className="list-disc ml-5 my-2 space-y-1 text-gray-700">
          {listItems.map((li, i) => (
            <li key={i} dangerouslySetInnerHTML={{ __html: inline(li) }} />
          ))}
        </ul>
      );
      listItems = [];
    }
  };

  function inline(s: string) {
    return s
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`(.+?)`/g, '<code class="bg-gray-100 px-1 rounded text-sm">$1</code>');
  }

  lines.forEach((raw, idx) => {
    const line = raw.trimEnd();
    if (/^#{1,6}\s/.test(line)) {
      flushList('l' + idx);
      const level = line.match(/^#+/)![0].length;
      const content = line.replace(/^#+\s/, '');
      const cls = level <= 2 ? 'text-xl font-bold text-gray-900 mt-4 mb-2' : 'text-lg font-semibold text-gray-800 mt-3 mb-1';
      elements.push(<div key={idx} className={cls} dangerouslySetInnerHTML={{ __html: inline(content) }} />);
    } else if (/^[-*]\s/.test(line)) {
      listItems.push(line.replace(/^[-*]\s/, ''));
    } else if (/^\d+\.\s/.test(line)) {
      listItems.push(line.replace(/^\d+\.\s/, ''));
    } else if (line === '') {
      flushList('l' + idx);
    } else {
      flushList('l' + idx);
      elements.push(<p key={idx} className="my-1 text-gray-700 leading-relaxed" dangerouslySetInnerHTML={{ __html: inline(line) }} />);
    }
  });
  flushList('end');

  return <div className="text-sm">{elements}</div>;
}
