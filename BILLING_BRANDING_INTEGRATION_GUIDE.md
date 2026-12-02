# Billing System with Professional Branding - Integration Guide

## Overview

Your billing system now includes professional invoice and quotation generation with company branding, integrated invoice/quotation management, and financial reporting. All components are fully database-backed with persistent storage.

## ✨ New Features

### 1. **Professional PDF Generation**
- Company logo support (PNG/JPG)
- Professional layout with header, footer, and dividers
- Two-column FROM/BILL TO design
- Professional financial summary with highlighted totals
- Automatic formatting with proper spacing
- Footer with generation timestamp and thank you message

### 2. **Integrated Components**

#### Create Document Tab
- Create invoices and quotations with professional PDF export
- Add company logo via URL
- Manage clients (create new or select existing)
- Line-by-line item management
- Tax, discount, and currency options
- Payment status tracking (Paid, Unpaid, Pending, Overdue, Partially Paid, N/A)

#### Invoices & Quotations Tab
- View all saved invoices and quotations
- Filter by type, status, date range, or search
- Inline status editing (change payment status immediately)
- Delete documents with confirmation
- Pagination with 10 items per page
- Color-coded status indicators

#### Financial Reports Tab
- Monthly breakdown with invoice counts and revenue totals
- Yearly overview with all monthly details
- Status breakdowns (paid, unpaid, pending, overdue)
- Month/year selectors for custom reporting periods
- Professional stat cards with key metrics
- Monthly detail table for yearly view

## 🎨 Using Company Branding

### Adding Your Company Logo

#### For Light Theme (Vindi-Edu Billing Workspace)
1. Navigate to the **Create Document** tab
2. Scroll to **Issuer / Company** section
3. Enter your company details:
   - Company name
   - Email
   - Phone
   - Tax/Registration ID
   - Company address
4. In the **Company logo URL** field, enter your logo URL:
   ```
   https://example.com/logo.png
   ```

#### Accepted Logo Formats
- PNG (recommended for transparency)
- JPG/JPEG
- GIF
- WebP
- Must be accessible via public URL
- Recommended size: 100-200px width

#### Logo Preview
Once you enter a URL, a preview will appear below the input field. If the image fails to load, check:
- URL is publicly accessible
- Image format is supported
- CORS settings allow access
- URL is correct and complete

### For Admin Panel (Dark Theme)
The same branding features are available in the Admin Panel's billing section with dark theme styling (cyan accents).

## 📊 Workflow

### Creating an Invoice with Branding

1. **Fill Client Information**
   - Select existing client or create new
   - Provide client name, email, and optional details

2. **Add Company Branding**
   - Company name (required)
   - Company address
   - Email and phone
   - Tax ID
   - **Logo URL** (optional but recommended)

3. **Add Line Items**
   - Click "Add item" for each product/service
   - Enter description, quantity, unit price
   - Remove items with trash icon

4. **Configure Document**
   - Set issue and due dates
   - Select currency (USD, EUR, GBP, NGN, ZAR)
   - Set payment status
   - Add tax rate and discount
   - Add payment terms or notes

5. **Save & Download**
   - Click "Save & Download [Type] PDF"
   - Document is saved to database
   - Professional PDF with logo downloads automatically

### Managing Saved Documents

1. Click **Invoices & Quotations** tab
2. Use filters to find documents:
   - Filter by type (Invoice/Quotation)
   - Filter by payment status
   - Filter by date range
   - Search by document number or issuer name
3. Actions available:
   - Change payment status (dropdown)
   - View details (eye icon)
   - Delete (trash icon)
4. Pagination for large lists (10 items per page)

### Viewing Financial Reports

1. Click **Financial Reports** tab
2. Choose view:
   - **Monthly**: Detailed breakdown for specific month
   - **Yearly**: Annual overview with monthly breakdown table
3. Select year and month (for monthly view)
4. View metrics:
   - Total revenue
   - Number of invoices issued
   - Invoice status breakdown (paid, unpaid, pending, overdue)
   - Payment information
5. Export data by copying from tables (if needed)

## 🏷️ Invoice Numbering

Invoices are automatically numbered with format:
```
INV-YYYYMMDD-XXXX  (for invoices)
QUO-YYYYMMDD-XXXX  (for quotations)
```

Example: `INV-20250902-1234`

## 💾 Database Storage

All documents are stored persistently with:
- Document number (unique per user)
- Issue and due dates
- Client information
- Line items
- Tax, discount, and totals
- Payment status
- Issuer/company information
- Payment history

### Row-Level Security
- Users only see their own documents
- Clients are isolated by user
- Payments are user-specific
- Full audit trail with created/updated timestamps

## 🎯 Logo Best Practices

### Dimensions
- Width: 100-200px (will be scaled to 30px in PDF)
- Height: Maintain aspect ratio
- Format: PNG preferred (supports transparency)

### URL Accessibility
- Must be publicly accessible (HTTP/HTTPS)
- CORS-enabled or from same domain
- Avoid redirects
- Use CDN for faster loading

### File Quality
- Keep file size under 2MB
- Use optimized images
- Avoid animated GIFs
- High DPI recommended for print quality

### Example URLs
```
https://mycdn.com/company-logo.png
https://storage.example.com/logos/mycompany.jpg
https://s3.amazonaws.com/logos/brand-logo.png
```

## 🔧 Customization

### Color Schemes
- **Light Theme (Vindi-Edu)**: Purple accents (RGB: 88, 28, 135)
- **Dark Theme (Admin)**: Cyan accents (RGB: 14, 116, 144)

### PDF Styling
To modify PDF appearance, edit:
- `src/components/vindi-edu/src/components/BillingWorkspace.tsx` (light theme)
- `src/components/mas/AdminPanelEnhanced.tsx` (dark theme)

Look for the `saveAndDownloadPdf` function to adjust:
- Colors (RGB values)
- Font sizes
- Spacing and margins
- Header/footer content

### Adding Logo Upload Instead of URL
To add file upload functionality:
1. Add file input in the form
2. Upload to Supabase Storage
3. Get public URL
4. Set as `issuer.logoUrl`

Example:
```typescript
const handleLogoUpload = async (file: File) => {
  const { data, error } = await supabase.storage
    .from('billing-assets')
    .upload(`logos/${Date.now()}.png`, file);
  
  if (!error && data) {
    const url = supabase.storage
      .from('billing-assets')
      .getPublicUrl(data.path).data.publicUrl;
    setIssuer({ ...issuer, logoUrl: url });
  }
};
```

## 📱 Responsive Design

All components are fully responsive:
- Mobile: Single column layout
- Tablet: Two-column with adjustments
- Desktop: Full three-column with optimal spacing
- PDFs: Consistent formatting across all devices

## 🔍 Troubleshooting

### Logo Not Appearing in PDF
- Check URL is publicly accessible
- Verify image format is supported
- Check browser console for error messages
- Try different image format (PNG usually works best)
- Ensure CORS headers allow access

### Documents Not Saving
- Verify you're authenticated
- Check RLS policies are enabled
- Look for error message in UI
- Check browser console for detailed error

### Reports Showing No Data
- Ensure documents exist for selected period
- Check date filtering is correct
- Verify user_id matches in database
- Try a different month/year

### Status Dropdown Not Working
- Refresh the page
- Clear browser cache
- Check database connection
- Verify RLS policies allow updates

## 🚀 Advanced Usage

### Bulk Export
To export multiple invoices:
1. Go to **Invoices & Quotations** tab
2. Filter to desired documents
3. Copy document list data (browser dev tools)
4. Export to Excel or CSV using external tool

### Custom Report Queries
For custom analytics, use:
```typescript
import { reportingService } from '@/services/reportingService';

// Get monthly report
const report = await reportingService.getMonthlyReport(2025, 9);

// Get yearly report
const yearlyReport = await reportingService.getYearlyReport(2025);

// Get overdue invoices
const overdue = await reportingService.getOverdueInvoices();

// Get client statistics
const stats = await reportingService.getClientStats('client-id');
```

### Manual Payment Recording
To record a payment programmatically:
```typescript
import { invoiceService } from '@/services/invoiceService';

await invoiceService.recordPayment({
  document_id: 'doc-id',
  amount: 1000,
  payment_date: new Date().toISOString(),
  payment_method: 'Bank Transfer',
  reference: 'TXN-12345'
});
```

## 📋 Checklist for Setup

- [ ] Test creating an invoice with logo URL
- [ ] Verify PDF downloads with logo
- [ ] Test status updates in invoice list
- [ ] Check monthly report for current period
- [ ] Verify yearly report aggregations
- [ ] Test filters in invoice list
- [ ] Confirm pagination works
- [ ] Test on mobile device
- [ ] Try different currencies
- [ ] Verify tax and discount calculations
- [ ] Test different date ranges
- [ ] Confirm client data persistence

## 🎓 Learning Resources

### Related Files
- `src/services/invoiceService.ts` - Business logic
- `src/services/reportingService.ts` - Analytics
- `src/components/InvoiceList.tsx` - List component
- `src/components/BillingReportingDashboard.tsx` - Reports component
- `supabase/migrations/0044_invoices_and_quotes_tracking.sql` - Database schema

### Key Components
- **BillingWorkspace** - Light theme invoice creation
- **AdminBillingWorkspace** - Dark theme invoice creation
- **InvoiceList** - Invoice management and filtering
- **BillingReportingDashboard** - Financial reporting

## 💡 Tips & Tricks

1. **Logo Sizing**: PDF will show logo at ~30px width, scale your logo accordingly
2. **Bulk Branding**: Store logo URL in company settings, use in all invoices
3. **Status Workflow**: Track with Unpaid → Pending → Paid workflow
4. **Tax Rates**: Common rates: 0% (no tax), 7%, 10%, 15%, 20%
5. **Currencies**: Supported: USD, EUR, GBP, NGN, ZAR
6. **Search Tip**: Search by invoice number or issuer name
7. **Monthly Reports**: Run monthly to track business metrics
8. **Client Reuse**: Save clients to avoid re-entering details

## 🆘 Support & Issues

If you encounter issues:

1. **Check the error message** displayed in the UI
2. **Look at browser console** (F12 → Console tab)
3. **Verify database migration** ran successfully
4. **Check RLS policies** are enabled
5. **Confirm Supabase connection**
6. **Test with sample data** first

## 📞 Next Steps

1. Start creating invoices with your company logo
2. Build client database by creating frequently-used clients
3. Monitor monthly reports for business insights
4. Set up regular invoice review process
5. Configure payment tracking workflow
6. Plan for payment gateway integration (future)

---

**Last Updated**: September 2025
**Version**: 1.0
**Status**: Production Ready
