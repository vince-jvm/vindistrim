export interface MarketingAssistantPayload {
  productName: string;
  productDescription: string;
  price: string;
  goal: string;
  tone: string;
  audience: string;
  notes: string;
}

export interface MarketingAssistantOutput {
  emailSubject: string;
  emailBody: string;
  socialPost: string;
  instagramCaption: string;
  whatsappMessage: string;
  hashtags: string[];
  adCopy: string;
}

export function buildMarketingPrompt(payload: MarketingAssistantPayload): string {
  return `You are an expert e-commerce marketing assistant for VindiStream marketplace stores.
Create marketing content for the following product.
Product name: ${payload.productName || 'Untitled product'}
Description: ${payload.productDescription || 'No description provided'}
Price: ${payload.price || 'Not specified'}
Goal: ${payload.goal || 'Promote sales'}
Tone: ${payload.tone || 'friendly and persuasive'}
Audience: ${payload.audience || 'existing customers'}
Extra notes: ${payload.notes || 'Keep it concise and conversion-focused'}

Return a JSON object with this exact shape:
{
  "emailSubject": "...",
  "emailBody": "...",
  "socialPost": "...",
  "instagramCaption": "...",
  "whatsappMessage": "...",
  "hashtags": ["tag1", "tag2"],
  "adCopy": "..."
}

Make the text compelling for an online store, suitable for email campaigns, social media posts, WhatsApp, and paid ads.`;
}

export function parseMarketingResponse(raw: string): MarketingAssistantOutput {
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  try {
    const parsed = JSON.parse(cleaned);
    return {
      emailSubject: parsed.emailSubject || 'New product launch',
      emailBody: parsed.emailBody || 'Check out this fresh product from our store.',
      socialPost: parsed.socialPost || 'New product just arrived. Tap in now!',
      instagramCaption: parsed.instagramCaption || 'New arrival in store now.',
      whatsappMessage: parsed.whatsappMessage || 'Hello! We just launched a new product you may love.',
      hashtags: Array.isArray(parsed.hashtags) ? parsed.hashtags.filter(Boolean) : ['#shopnow', '#newarrival'],
      adCopy: parsed.adCopy || 'Discover this product today and shop now.',
    };
  } catch {
    return {
      emailSubject: 'New product launch',
      emailBody: cleaned || 'Check out this fresh product from our store.',
      socialPost: cleaned || 'New product just arrived. Tap in now!',
      instagramCaption: cleaned || 'New arrival in store now.',
      whatsappMessage: cleaned || 'Hello! We just launched a new product you may love.',
      hashtags: ['#shopnow', '#newarrival'],
      adCopy: cleaned || 'Discover this product today and shop now.',
    };
  }
}
