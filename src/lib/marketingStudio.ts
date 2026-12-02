export interface MarketingCopyInput {
  businessName?: string;
  productName?: string;
  description?: string;
  price?: string;
  contact?: string;
  headline?: string;
}

export function buildTemplateMarketingCopy(input: MarketingCopyInput) {
  const product = input.productName?.trim() || 'our latest offer';
  const business = input.businessName?.trim() || 'your local business';
  const description = input.description?.trim() || 'Made with care and ready for you.';
  const price = input.price?.trim() ? ` for ${input.price.trim()}` : '';
  const contact = input.contact?.trim();
  return {
    headline: input.headline?.trim() || `A good find from ${business}`,
    slogan: `Good things, made nearby.`,
    caption: `${product}${price}. ${description} Visit ${business}${contact ? ` or WhatsApp ${contact}` : ''} today.`,
    whatsapp: `Hello! ${product}${price} is available now from ${business}. ${description}${contact ? ` Call or WhatsApp ${contact}.` : ''}`,
  };
}