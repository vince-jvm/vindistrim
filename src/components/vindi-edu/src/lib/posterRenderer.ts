export interface PosterCopy {
  headline: string;
  subheadline: string;
  body: string;
  callToAction: string;
  brandName: string;
  eyebrow?: string;
  accentColor?: string;
  highlights?: Array<{ title: string; detail: string }>;
  eventDetails?: string;
  footer?: string;
  layoutStyle?: 'features' | 'process' | 'event';
  colorMode?: 'light' | 'dark';
}

export interface PosterDesign extends PosterCopy {
  artDirection: string;
}

export type PosterFormat = 'portrait' | 'square' | 'landscape';

export function getVisualRequestDetails(request: string) {
  const isVisualRequest =
    /\b(?:design|create|generate|make|draw|illustrate|produce|build)\b/i.test(request)
    && /\b(?:posters?|flyers?|infographics?|images?|illustrations?|graphics?|covers?|ads?|adverts?|advertisements?|advertising|banners?|billboards?|brochures?|campaigns?)\b/i.test(request);
  const isAdvertisement = /\b(?:ads?|adverts?|advertisements?|advertising|commercial|promotion(?:al)?|brand|product|business|sale|campaign)\b/i.test(request);
  const topicMatch = request.match(/\b(?:about|for|on|of)\s+(.+?)(?:[.!?]|$)/i);
  const topic = topicMatch?.[1] || request;
  const cleanedTopic = topic
    .replace(/\b(?:please|can|could|you|i|want|need|help|me|to|do|make|create|design|generate|draw|illustrate|produce|build|a|an|the|professional|pictorial|poster|posters|flyer|flyers|infographic|infographics|image|images|illustration|illustrations|graphic|graphics|cover|covers|ad|ads|advert|adverts|advertisement|advertisements|advertising|banner|banners|billboard|billboards|brochure|brochures)\b/gi, ' ')
    .replace(/\s+/g, ' ');
  const title = (topicMatch ? cleanedTopic : cleanedTopic.replace(/\bvisual\b/gi, ' '))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 90)
    || (isAdvertisement ? 'Professional Advertisement' : 'Professional Poster');

  return { isVisualRequest, isAdvertisement, title };
}

const posterSizes: Record<PosterFormat, { width: number; height: number }> = {
  portrait: { width: 1080, height: 1350 },
  square: { width: 1080, height: 1080 },
  landscape: { width: 1600, height: 900 },
};

export function parsePosterDesign(value: string, fallbackTitle: string, fallbackBrandName: string): PosterDesign {
  const firstBrace = value.indexOf('{');
  const lastBrace = value.lastIndexOf('}');
  if (firstBrace < 0 || lastBrace <= firstBrace) {
    throw new Error('The assistant could not prepare poster text. Please try again.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(value.slice(firstBrace, lastBrace + 1));
  } catch {
    throw new Error('The assistant could not format the poster text. Please try again.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('The assistant returned an invalid poster design. Please try again.');
  }

  const data = parsed as Record<string, unknown>;
  const read = (keys: string[], maxLength: number) => {
    const result = keys
      .map((key) => data[key])
      .find((item): item is string => typeof item === 'string' && !!item.trim());
    return result?.trim().slice(0, maxLength) || '';
  };
  const rawHighlights = data.highlights;
  const highlights = Array.isArray(rawHighlights)
    ? rawHighlights.slice(0, 4).flatMap((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
      const highlight = item as Record<string, unknown>;
      const title = typeof highlight.title === 'string' ? highlight.title.trim().slice(0, 36) : '';
      const detail = typeof highlight.detail === 'string'
        ? highlight.detail.trim().slice(0, 58)
        : typeof highlight.description === 'string'
          ? highlight.description.trim().slice(0, 58)
          : '';
      return title ? [{ title, detail }] : [];
    })
    : [];
  const requestedLayout = read(['layoutStyle'], 20);
  const title = fallbackTitle.trim().slice(0, 100);
  const requestedAccent = read(['accentColor'], 7);
  const fallbackAccent = fallbackBrandName.toLowerCase().includes('vindi') ? '#a78bfa' : '#f59e0b';
  const layoutStyle = requestedLayout === 'features' || requestedLayout === 'process' || requestedLayout === 'event'
    ? requestedLayout
    : highlights.length ? 'features' : 'event';
  const requestedColorMode = read(['colorMode'], 10);
  const design: PosterDesign = {
    headline: read(['headline', 'title'], 100) || title,
    subheadline: read(['subheadline', 'subtitle'], 150),
    body: read(['body', 'description', 'summary'], 240),
    callToAction: read(['callToAction', 'cta', 'buttonText'], 60),
    brandName: read(['brandName', 'brand'], 42) || fallbackBrandName,
    eyebrow: read(['eyebrow', 'campaignLabel'], 36),
    accentColor: /^#[0-9a-f]{6}$/i.test(requestedAccent) ? requestedAccent : fallbackAccent,
    highlights,
    eventDetails: read(['eventDetails', 'dateAndTime', 'details'], 120),
    footer: read(['footer', 'website', 'contact'], 100),
    layoutStyle,
    colorMode: requestedColorMode === 'light' || requestedColorMode === 'dark'
      ? requestedColorMode
      : fallbackBrandName.toLowerCase().includes('vindi') ? 'dark' : 'light',
    artDirection: read(['artDirection', 'visualDirection', 'imagePrompt'], 1200)
      || `Create a premium editorial visual for "${title}" with a clear focal point, refined color palette, balanced composition, strong contrast, and uncluttered space for readable typography.`,
  };

  if (!design.headline) {
    throw new Error('Add a topic or headline so the assistant can design your flyer.');
  }
  return design;
}

function wrapText(context: CanvasRenderingContext2D, value: string, maxWidth: number, maxLines: number): string[] {
  const words = value.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && context.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
      if (lines.length === maxLines) break;
    } else {
      line = candidate;
    }
  }

  if (line && lines.length < maxLines) lines.push(line);
  if (lines.length === maxLines && words.join(' ') !== lines.join(' ')) {
    const lastLine = lines[maxLines - 1];
    lines[maxLines - 1] = `${lastLine.replace(/[.…]+$/, '')}…`;
  }
  return lines;
}

export async function renderProfessionalPoster(
  sourceUrl: string,
  copy: PosterCopy,
  format: PosterFormat,
): Promise<Blob> {
  const image = new Image();
  image.crossOrigin = 'anonymous';
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('The saved artwork could not be loaded for poster design.'));
    image.src = sourceUrl;
  });

  const { width, height } = posterSizes[format];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser could not prepare the poster canvas.');

  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const imageWidth = image.naturalWidth * scale;
  const imageHeight = image.naturalHeight * scale;
  context.drawImage(image, (width - imageWidth) / 2, (height - imageHeight) / 2, imageWidth, imageHeight);

  const lightMode = copy.colorMode === 'light';
  const foreground = lightMode ? '#21152f' : '#ffffff';
  const designUnit = Math.min(width, height);
  const margin = Math.round(designUnit * 0.07);
  const accent = /^#[0-9a-f]{6}$/i.test(copy.accentColor || '') ? copy.accentColor! : '#a78bfa';
  const brandName = (copy.brandName || '').trim().toLocaleUpperCase().slice(0, 42);
  if (brandName) {
    context.textBaseline = 'top';
    context.font = `700 ${Math.round(designUnit * 0.021)}px Arial, sans-serif`;
    context.fillStyle = foreground;
    context.shadowColor = 'rgba(0,0,0,0.62)';
    context.shadowBlur = Math.round(designUnit * 0.006);
    context.fillText(brandName, margin, margin, width - margin * 2);
  }

  const contentX = margin;
  const contentWidth = width - margin * 2;
  const contentTop = Math.round(height * (format === 'landscape' ? 0.3 : format === 'square' ? 0.32 : 0.38));
  const contentBottom = height - margin;
  const titleSize = Math.round(Math.min(width * 0.075, height * 0.068));
  const blocks: Array<{ text: string; size: number; weight: number; color: string; maxLines: number; gap: number }> = [];
  const addBlock = (text: string | undefined, size: number, weight: number, color: string, maxLines: number, gap: number) => {
    const trimmed = text?.trim();
    if (trimmed) blocks.push({ text: trimmed, size, weight, color, maxLines, gap });
  };
  addBlock(copy.eyebrow?.toLocaleUpperCase(), designUnit * 0.019, 700, accent, 1, designUnit * 0.012);
  addBlock(copy.headline, titleSize, 700, foreground, format === 'landscape' ? 2 : 3, designUnit * 0.014);
  addBlock(copy.subheadline, Math.min(width * 0.031, height * 0.035), 600, accent, 2, designUnit * 0.012);
  addBlock(copy.body, Math.min(width * 0.023, height * 0.027), 400, foreground, 2, designUnit * 0.012);
  addBlock(copy.eventDetails?.slice(0, 120), designUnit * 0.019, 600, foreground, 2, designUnit * 0.012);
  for (const [index, highlight] of (copy.highlights || []).slice(0, 4).entries()) {
    addBlock(`${copy.layoutStyle === 'process' ? `${index + 1}. ` : '• '}${highlight.title}${highlight.detail ? ` — ${highlight.detail}` : ''}`, designUnit * 0.017, 600, foreground, 2, designUnit * 0.006);
  }
  addBlock(copy.callToAction, designUnit * 0.022, 700, accent, 1, designUnit * 0.016);
  addBlock(copy.footer?.slice(0, 100), designUnit * 0.014, 500, foreground, 1, designUnit * 0.008);

  const availableHeight = contentBottom - contentTop;
  let scaleFactor = 1;
  let measuredBlocks = blocks.map((block) => ({ ...block, lines: [] as string[], lineHeight: 0, renderedGap: 0 }));
  for (let attempt = 0; attempt < 7; attempt += 1) {
    let totalHeight = 0;
    measuredBlocks = blocks.map((block) => {
      const size = Math.max(12, Math.round(block.size * scaleFactor));
      context.font = `${block.weight} ${size}px Arial, sans-serif`;
      const lines = wrapText(context, block.text, contentWidth, block.maxLines);
      const lineHeight = Math.round(size * 1.2);
      const renderedGap = Math.round(block.gap * scaleFactor);
      totalHeight += renderedGap + lines.length * lineHeight;
      return { ...block, size, lines, lineHeight, renderedGap };
    });
    if (totalHeight <= availableHeight || attempt === 6) break;
    scaleFactor *= Math.max(0.55, availableHeight / totalHeight * 0.94);
  }

  let y = contentTop;
  context.textAlign = 'left';
  context.textBaseline = 'top';
  context.shadowColor = lightMode ? 'rgba(255,255,255,0.72)' : 'rgba(0,0,0,0.72)';
  context.shadowBlur = Math.round(designUnit * 0.006);
  for (const block of measuredBlocks) {
    y += block.renderedGap;
    context.font = `${block.weight} ${block.size}px Arial, sans-serif`;
    context.fillStyle = block.color;
    for (const line of block.lines) {
      if (y + block.lineHeight > contentBottom) break;
      context.fillText(line, contentX, y, contentWidth);
      y += block.lineHeight;
    }
  }
  context.shadowBlur = 0;
  context.shadowColor = 'transparent';

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The finished poster could not be exported.'));
    }, 'image/png');
  });
}
