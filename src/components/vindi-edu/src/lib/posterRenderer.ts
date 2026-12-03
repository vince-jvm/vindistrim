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

export function createVindiStreamServicesDesign(brandName: string): PosterDesign {
  const brand = brandName.trim() || 'VindiStream';
  return {
    eyebrow: 'ONE DIGITAL WORLD',
    headline: 'Shop. Stream. Connect. Learn.',
    subheadline: 'Marketplace · live channels · chat rooms · online learning',
    body: `Explore the services ${brand} brings together.`,
    callToAction: `Explore ${brand}`,
    brandName: brand,
    accentColor: '#a78bfa',
    colorMode: 'dark',
    layoutStyle: 'features',
    highlights: [
      { title: 'Marketplace', detail: 'Products and seller stores' },
      { title: 'Live streaming', detail: 'Channels, schedules and recordings' },
      { title: 'Live chat', detail: 'Interactive audience sessions' },
      { title: 'Education + AI marketing', detail: 'VindiEducation and AI Marketing Studio' },
    ],
    artDirection: `Create a premium, custom 3D editorial campaign visual for ${brand}. Use a deep midnight-navy and indigo world with controlled cobalt, violet, and cyan lighting. Arrange four refined, unlabeled symbolic objects in the upper half: a live-video play lens, a minimal shopping bag, an interactive chat bubble, and an open book with a creative spark. Give the objects distinct silhouettes and a shared art direction, with cinematic studio lighting, realistic materials, sophisticated depth, and a single clear focal point. Reserve the lower half as quiet negative space for the designed typography panel. This is a polished technology brand campaign, not a stock photograph.`,
  };
}

export function getVisualRequestDetails(request: string) {
  const isVisualRequest =
    /\b(?:design|create|generate|make|draw|illustrate|produce|build)\b/i.test(request)
    && /\b(?:posters?|flyers?|infographics?|images?|illustrations?|graphics?|covers?|ads?|adverts?|advertisements?|advertising|banners?|billboards?|brochures?|campaigns?)\b/i.test(request);
  const isAdvertisement = /\b(?:ads?|adverts?|advertisements?|advertising|commercial|promotion(?:al)?|brand|product|business|sale|campaign|services?|servives?)\b/i.test(request);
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
  const foreground = lightMode ? '#17172f' : '#ffffff';
  const designUnit = Math.min(width, height);
  const margin = Math.round(designUnit * 0.07);
  const accent = /^#[0-9a-f]{6}$/i.test(copy.accentColor || '') ? copy.accentColor! : '#a78bfa';
  const brandName = (copy.brandName || '').trim().slice(0, 42);
  const contentX = margin;
  const contentWidth = width - margin * 2;
  const panelTop = Math.round(height * (format === 'landscape' ? 0.22 : format === 'square' ? 0.27 : 0.32));
  const contentTop = Math.round(height * (format === 'landscape' ? 0.29 : format === 'square' ? 0.34 : 0.39));
  const contentBottom = height - margin;

  const panelGradient = context.createLinearGradient(0, panelTop, 0, height);
  if (lightMode) {
    panelGradient.addColorStop(0, 'rgba(249, 249, 255, 0)');
    panelGradient.addColorStop(0.08, 'rgba(249, 249, 255, 0.96)');
    panelGradient.addColorStop(0.22, '#f9f9ff');
  } else {
    panelGradient.addColorStop(0, 'rgba(13, 16, 43, 0)');
    panelGradient.addColorStop(0.08, 'rgba(13, 16, 43, 0.96)');
    panelGradient.addColorStop(0.22, '#0d102b');
  }
  context.fillStyle = panelGradient;
  context.fillRect(0, panelTop, width, height - panelTop);
  context.fillStyle = accent;
  context.fillRect(margin, panelTop, Math.round(designUnit * 0.15), Math.max(4, Math.round(designUnit * 0.006)));

  context.textBaseline = 'top';
  context.textAlign = 'left';
  if (brandName) {
    const brandFontSize = Math.round(designUnit * 0.024);
    const brandPadding = Math.round(designUnit * 0.018);
    const brandHeight = Math.round(designUnit * 0.06);
    const markerWidth = Math.max(5, Math.round(designUnit * 0.008));
    context.font = `700 ${brandFontSize}px Inter, Arial, sans-serif`;
    const brandWidth = Math.min(contentWidth, context.measureText(brandName).width + brandPadding * 2 + markerWidth);
    context.fillStyle = lightMode ? 'rgba(255, 255, 255, 0.94)' : 'rgba(13, 16, 43, 0.84)';
    context.fillRect(margin, margin, brandWidth, brandHeight);
    context.fillStyle = accent;
    context.fillRect(margin, margin, markerWidth, brandHeight);
    context.fillStyle = foreground;
    context.fillText(brandName, margin + markerWidth + brandPadding, margin + Math.round(brandHeight * 0.22), contentWidth - brandPadding);
  }

  const normalizedBrand = brandName.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '');
  const normalizedEyebrow = (copy.eyebrow || '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, '');
  const showEyebrow = !!copy.eyebrow?.trim()
    && (!normalizedBrand || !normalizedEyebrow.includes(normalizedBrand));
  const blocks: Array<{ text: string; size: number; weight: number; color: string; maxLines: number; gap: number }> = [];
  const addBlock = (text: string | undefined, size: number, weight: number, color: string, maxLines: number, gap: number) => {
    const trimmed = text?.trim();
    if (trimmed) blocks.push({ text: trimmed, size, weight, color, maxLines, gap });
  };
  if (showEyebrow) addBlock(copy.eyebrow?.toLocaleUpperCase(), designUnit * 0.018, 700, accent, 1, designUnit * 0.01);
  addBlock(copy.headline, Math.min(width * 0.074, height * 0.066), 800, foreground, 2, designUnit * 0.012);
  addBlock(copy.subheadline, Math.min(width * 0.03, height * 0.033), 600, accent, 2, designUnit * 0.01);
  addBlock(copy.body, Math.min(width * 0.021, height * 0.025), 400, foreground, 2, designUnit * 0.012);
  addBlock(copy.eventDetails?.slice(0, 120), designUnit * 0.017, 600, foreground, 2, designUnit * 0.01);

  const highlights = (copy.highlights || []).slice(0, 4);
  const highlightColumnGap = Math.round(designUnit * 0.012);
  const highlightRowGap = Math.round(designUnit * 0.01);
  const highlightWidth = Math.round((contentWidth - highlightColumnGap) / 2);
  const availableHeight = contentBottom - contentTop;
  let scaleFactor = 1;
  let measuredBlocks = blocks.map((block) => ({ ...block, lines: [] as string[], lineHeight: 0, renderedGap: 0 }));
  let callToActionSize = 0;
  let callToActionHeight = 0;
  for (let attempt = 0; attempt < 7; attempt += 1) {
    let textHeight = 0;
    measuredBlocks = blocks.map((block) => {
      const size = Math.max(12, Math.round(block.size * scaleFactor));
      context.font = `${block.weight} ${size}px Inter, Arial, sans-serif`;
      const lines = wrapText(context, block.text, contentWidth, block.maxLines);
      const lineHeight = Math.round(size * 1.18);
      const renderedGap = Math.round(block.gap * scaleFactor);
      textHeight += renderedGap + lines.length * lineHeight;
      return { ...block, size, lines, lineHeight, renderedGap };
    });

    callToActionSize = Math.max(12, Math.round(designUnit * 0.019 * scaleFactor));
    callToActionHeight = copy.callToAction ? Math.round(callToActionSize * 2.5) : 0;
    const highlightRows = Math.ceil(highlights.length / 2);
    const highlightHeight = highlightRows * Math.round(designUnit * 0.082 * scaleFactor)
      + Math.max(0, highlightRows - 1) * highlightRowGap;
    const optionalGaps = (highlights.length ? designUnit * 0.014 : 0)
      + (callToActionHeight ? designUnit * 0.018 : 0);
    const footerHeight = copy.footer ? designUnit * 0.03 : 0;
    const totalHeight = textHeight + highlightHeight + optionalGaps + callToActionHeight + footerHeight;
    if (totalHeight <= availableHeight || attempt === 6) break;
    scaleFactor *= Math.max(0.62, availableHeight / totalHeight * 0.94);
  }

  let y = contentTop;
  for (const block of measuredBlocks) {
    y += block.renderedGap;
    context.font = `${block.weight} ${block.size}px Inter, Arial, sans-serif`;
    context.fillStyle = block.color;
    for (const line of block.lines) {
      if (y + block.lineHeight > contentBottom) break;
      context.fillText(line, contentX, y, contentWidth);
      y += block.lineHeight;
    }
  }

  if (highlights.length) {
    y += Math.round(designUnit * 0.014);
    const cardBackground = lightMode ? 'rgba(29, 34, 73, 0.055)' : 'rgba(255, 255, 255, 0.08)';
    const markerWidth = Math.max(4, Math.round(designUnit * 0.005));
    const cardPadding = Math.round(designUnit * 0.012 * scaleFactor);
    const cardHeight = Math.round(designUnit * 0.082 * scaleFactor);
    const titleSize = Math.max(12, Math.round(designUnit * 0.016 * scaleFactor));
    const detailSize = Math.max(11, Math.round(designUnit * 0.013 * scaleFactor));
    const titleLineHeight = Math.round(titleSize * 1.15);
    const detailLineHeight = Math.round(detailSize * 1.18);

    for (let index = 0; index < highlights.length; index += 2) {
      const row = highlights.slice(index, index + 2);
      row.forEach((highlight, column) => {
        const x = contentX + column * (highlightWidth + highlightColumnGap);
        context.fillStyle = cardBackground;
        context.fillRect(x, y, highlightWidth, cardHeight);
        context.fillStyle = accent;
        context.fillRect(x, y, markerWidth, cardHeight);

        const textX = x + cardPadding + markerWidth;
        const textWidth = highlightWidth - cardPadding * 2 - markerWidth;
        context.font = `700 ${titleSize}px Inter, Arial, sans-serif`;
        const titleLines = wrapText(context, highlight.title, textWidth, 1);
        context.fillStyle = accent;
        titleLines.forEach((line, lineIndex) => context.fillText(line, textX, y + cardPadding + lineIndex * titleLineHeight, textWidth));
        context.font = `400 ${detailSize}px Inter, Arial, sans-serif`;
        const detailLines = wrapText(context, highlight.detail, textWidth, 2);
        context.fillStyle = foreground;
        detailLines.forEach((line, lineIndex) => context.fillText(
          line,
          textX,
          y + cardPadding + titleLineHeight + lineIndex * detailLineHeight,
          textWidth,
        ));
      });
      y += cardHeight + (index + 2 < highlights.length ? highlightRowGap : 0);
    }
  }

  if (copy.callToAction?.trim()) {
    y += Math.round(designUnit * 0.018);
    context.font = `700 ${callToActionSize}px Inter, Arial, sans-serif`;
    const buttonPadding = Math.round(designUnit * 0.022);
    const buttonWidth = Math.min(contentWidth, context.measureText(copy.callToAction).width + buttonPadding * 2);
    context.fillStyle = lightMode ? '#17172f' : '#ffffff';
    context.fillRect(contentX, y, buttonWidth, callToActionHeight);
    context.fillStyle = accent;
    context.fillRect(contentX, y, Math.max(4, Math.round(designUnit * 0.006)), callToActionHeight);
    context.fillStyle = lightMode ? '#ffffff' : '#17172f';
    context.fillText(
      copy.callToAction,
      contentX + buttonPadding,
      y + Math.round((callToActionHeight - callToActionSize * 1.2) / 2),
      buttonWidth - buttonPadding * 2,
    );
    y += callToActionHeight;
  }

  if (copy.footer?.trim()) {
    context.font = `500 ${Math.max(11, Math.round(designUnit * 0.014 * scaleFactor))}px Inter, Arial, sans-serif`;
    context.fillStyle = foreground;
    context.fillText(copy.footer.slice(0, 100), contentX, Math.min(contentBottom, y + designUnit * 0.018), contentWidth);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The finished poster could not be exported.'));
    }, 'image/png');
  });
}
