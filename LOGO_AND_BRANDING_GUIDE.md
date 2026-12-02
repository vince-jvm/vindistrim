# Company Logo & Branding - Quick Reference

## 🎨 Adding Your Company Logo

### Quick Steps

1. **Get Your Logo URL**
   - Upload logo to your website/CDN
   - Get the public URL (must be accessible without authentication)
   - Ensure it's HTTPS

2. **Paste in Billing Form**
   - Go to Create Document tab
   - Scroll to "Issuer / Company" section
   - Paste URL in "Company logo URL" field
   - Preview appears automatically below

3. **Save & Download**
   - Create your invoice/quotation as usual
   - Logo will appear at top of PDF automatically
   - Download and use

### Example Logo URLs

**Format**: `https://domain.com/path/to/logo.png`

**Common Hosting Options**:
```
Supabase Storage:
https://project-id.supabase.co/storage/v1/object/public/logos/my-logo.png

AWS S3:
https://my-bucket.s3.amazonaws.com/logos/company-logo.png

CDN:
https://cdn.example.com/static/logo.png

Self-hosted:
https://mysite.com/assets/company-logo.png

Firebase Storage:
https://firebasestorage.googleapis.com/v0/b/project-id.appspot.com/o/logos%2Flogo.png
```

## 📐 Logo Specifications

### Ideal Dimensions
- **Width**: 150-200px
- **Height**: 50-100px  
- **Aspect Ratio**: 2:1 to 3:1 (wider logos work best)
- **Padding**: Build in 10-20px padding around logo

### File Format & Quality
| Format | Best For | Notes |
|--------|----------|-------|
| PNG    | ✅ Recommended | Supports transparency, smaller file size |
| JPG    | ✅ Good | Use if PNG not available |
| GIF    | ⚠️ OK | Avoid animated GIFs |
| WebP   | ✅ Modern | Good compression, wider support now |
| SVG    | ⚠️ Limited | jsPDF may not render all SVG features |

### File Size
- Target: 50-200 KB
- Maximum: 2 MB
- Optimize with tools like TinyPNG or Compressor.io

## 🌐 Where to Host Your Logo

### Option 1: Supabase Storage (Recommended)
**Best for**: Integrated with your app

```typescript
// 1. Upload to Supabase
const { data, error } = await supabase.storage
  .from('billing-logos')
  .upload('my-company-logo.png', logoFile);

// 2. Get public URL
const { data: { publicUrl } } = supabase.storage
  .from('billing-logos')
  .getPublicUrl('my-company-logo.png');

// 3. Use in billing form
setIssuer({ ...issuer, logoUrl: publicUrl });
```

### Option 2: AWS S3
**Best for**: High-volume, global distribution

1. Upload logo to S3 bucket
2. Make object public (or use signed URLs)
3. Get URL: `https://bucket-name.s3.amazonaws.com/logos/logo.png`

### Option 3: Cloudinary
**Best for**: Image optimization, transformations

1. Create free Cloudinary account
2. Upload logo
3. Use URL: `https://res.cloudinary.com/your-cloud/image/upload/v1/logos/logo.png`

### Option 4: Free Image Hosting
- **imgur.com** - Simple, free, reliable
- **imgbox.com** - No account needed
- **postimages.org** - Quick uploads
- **imagehost.io** - Permanent links

## 🖼️ Creating or Converting Your Logo

### Online Logo Makers (Free)
- **Looka** - AI-powered logo design
- **Canva** - Drag-and-drop design
- **LogoMaker** - Simple customizable logos
- **DesignEvo** - Logo editor

### Converting to PNG
**If you have SVG or AI file**:
1. Online converter: convertio.co, cloudconvert.com
2. Photoshop or GIMP (free)
3. Inkscape (free, open-source)
4. Online editor: photopea.com

### Optimization Tools
```bash
# TinyPNG (online or npm package)
npm install tinypng
# Then upload logo to tinypng.com

# ImageMagick (command line)
convert logo.jpg -resize 200x100 -quality 85 logo-optimized.png

# GraphicsMagick
gm convert logo.png -resize 150x75 logo-small.png
```

## ✅ Logo Best Practices

### Do's ✅
- ✅ Use PNG with transparency
- ✅ Keep aspect ratio consistent
- ✅ Use high-resolution source (200%+ of intended size)
- ✅ Test on actual PDF before using
- ✅ Use public URLs (no authentication required)
- ✅ Keep logo consistent across all invoices
- ✅ Include adequate padding/whitespace
- ✅ Use HTTPS URLs

### Don'ts ❌
- ❌ Don't use small/low-res logos (scales poorly)
- ❌ Don't use animated GIFs (won't animate in PDF)
- ❌ Don't use URLs behind login
- ❌ Don't use very large files (slow loading)
- ❌ Don't change logo URL frequently
- ❌ Don't use HTTP (security issue)
- ❌ Don't use logos with text that needs to be readable (scales down)

## 🎯 Testing Your Logo

### Step 1: Verify URL
1. Copy your logo URL into browser address bar
2. Image should display directly
3. No login page or redirect

### Step 2: Test in Billing Form
1. Paste URL in "Company logo URL" field
2. Check preview appears below
3. Create test invoice
4. Download PDF

### Step 3: Inspect PDF
1. Open downloaded PDF
2. Check logo appears at top
3. Check quality (should be crisp)
4. Check alignment (centered top-left)
5. Check size (shouldn't dominate page)

## 📋 Multi-Brand Setup

### If You Have Multiple Brands

Option A: Use Different Accounts
- Separate Supabase projects per brand
- Each has own billing workspace

Option B: Store Multiple Logos
1. Keep library of logo URLs by brand
2. Select logo when creating invoice
3. Update issuer details per brand

```typescript
const BRAND_CONFIGS = {
  'brand-a': {
    name: 'Brand A Ltd',
    logoUrl: 'https://cdn.example.com/logo-a.png',
    email: 'billing@brand-a.com',
    phone: '+1-234-567-8900'
  },
  'brand-b': {
    name: 'Brand B Inc',
    logoUrl: 'https://cdn.example.com/logo-b.png',
    email: 'billing@brand-b.com',
    phone: '+1-234-567-8901'
  }
};

// Select brand
const selectedBrand = BRAND_CONFIGS['brand-a'];
setIssuer(selectedBrand);
```

## 🔒 Security Considerations

### Public URLs Only
- Logo URL must be publicly accessible
- No authentication required
- Consider using signed URLs if sensitive

### HTTPS Required
- Always use HTTPS
- Avoid HTTP URLs
- Check security certificate

### CORS Headers
- Logo must be served with proper CORS headers
- If self-hosted, enable CORS for jsPDF access
- Most CDNs have CORS enabled by default

## 🐛 Troubleshooting Logo Issues

### Logo Not Showing in PDF

**Problem**: Logo URL entered but doesn't appear in PDF

**Solutions**:
1. Verify URL is correct and accessible
2. Try opening URL in new browser tab
3. Check image format (PNG/JPG work best)
4. Try HTTPS instead of HTTP
5. Clear browser cache and try again
6. Check browser console (F12) for errors
7. Try a different image from different host

### Logo Looks Blurry

**Problem**: Logo quality poor in PDF

**Solutions**:
1. Use higher resolution source image
2. Ensure source is at least 200px wide
3. Use PNG instead of JPG
4. Optimize image with TinyPNG
5. Check original file quality

### Logo Takes Too Long to Load

**Problem**: Saving invoice is slow

**Solutions**:
1. Compress logo image (target <100KB)
2. Use CDN instead of self-hosted
3. Use faster image format (WebP)
4. Reduce image dimensions
5. Consider embedding logo vs URL later

### Logo Not Centered or Sized Wrong

**Problem**: Logo position/size incorrect in PDF

**Info**: Logo is automatically sized to 30px width in PDF. Adjust your source image dimensions accordingly.

## 💾 Saving Logo Settings

### Option 1: Per-Invoice
- Paste logo URL each time
- Good for single-brand usage

### Option 2: Local Storage
```typescript
// Save to browser
localStorage.setItem('companyLogo', logoUrl);

// Load on startup
const savedLogo = localStorage.getItem('companyLogo');
if (savedLogo) setIssuer({ ...issuer, logoUrl: savedLogo });
```

### Option 3: Database
```typescript
// Save company profile with logo
await supabase
  .from('company_settings')
  .upsert({
    user_id: userId,
    logo_url: logoUrl,
    updated_at: new Date().toISOString()
  });

// Load on app startup
const { data } = await supabase
  .from('company_settings')
  .select('logo_url')
  .single();
setIssuer({ ...issuer, logoUrl: data.logo_url });
```

## 🎬 Example Workflow

```
1. Create logo (Canva/Looka)
   ↓
2. Export as PNG 200x100px
   ↓
3. Optimize with TinyPNG
   ↓
4. Upload to Supabase Storage/S3
   ↓
5. Get public URL
   ↓
6. Paste in billing form
   ↓
7. Test with sample invoice
   ↓
8. Download PDF, verify quality
   ↓
9. Save URL for future use
   ↓
10. Create real invoices with logo
```

## 📚 Resources

### Logo Design
- Canva: https://canva.com
- Looka: https://looka.com
- DesignEvo: https://www.designevo.com

### Image Optimization
- TinyPNG: https://tinypng.com
- Compressor.io: https://compressor.io
- ImageOptim: https://imageoptim.com

### Image Hosting
- Supabase: https://supabase.com/storage
- AWS S3: https://aws.amazon.com/s3/
- Cloudinary: https://cloudinary.com
- Imgur: https://imgur.com

### Tools
- Photopea (online editor): https://photopea.com
- Convertio (format converter): https://convertio.co
- CloudConvert: https://cloudconvert.com

---

**Pro Tip**: Use the same logo URL for all your invoices for consistent branding across all documents. Save it somewhere safe!
