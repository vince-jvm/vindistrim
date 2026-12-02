import { useMemo, useState, useEffect } from 'react';
import { Download, FileText, Plus, Trash2, AlertCircle, CheckCircle, Image, List } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { createDocumentNumber, getInvoiceErrorMessage, invoiceService } from '@/services/invoiceService';
import { CURRENCIES } from '@/lib/currency';
import InvoiceList from '@/components/InvoiceList';

type DocumentType = 'invoice' | 'quotation';
type TabType = 'create' | 'list';

interface Client {
  id: string;
  name: string;
  contact_person: string;
  email: string;
  phone: string;
  address: string;
  tax_id: string;
}

interface LineItem {
  id: number | string;
  description: string;
  quantity: number;
  unitPrice: number;
}

const emptyClient: Omit<Client, 'id'> = { name: '', contact_person: '', email: '', phone: '', address: '', tax_id: '' };
const inputClass = 'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition focus:border-purple-500 focus:ring-2 focus:ring-purple-100';

const createEmptyForm = () => ({
  client: { ...emptyClient },
  issuer: { name: '', email: '', phone: '', address: '', taxId: '', logoUrl: '' },
  items: [{ id: Date.now(), description: '', quantity: 1, unitPrice: 0 }],
  taxRate: 0,
  discount: 0,
  currency: 'USD',
  issueDate: new Date().toISOString().slice(0, 10),
  dueDate: '',
  paymentStatus: 'unpaid' as 'unpaid' | 'paid' | 'pending' | 'overdue' | 'partially_paid' | 'not_applicable',
  notes: '',
});

function money(value: number, currency: string) {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(value);
}

export default function BillingWorkspace() {
  const [activeTab, setActiveTab] = useState<TabType>('create');
  const [documentType, setDocumentType] = useState<DocumentType>('invoice');
  const [clients, setClients] = useState<Client[]>([]);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [client, setClient] = useState(emptyClient);
  const [issuer, setIssuer] = useState({ name: '', email: '', phone: '', address: '', taxId: '', logoUrl: '' });
  const [savedIssuer, setSavedIssuer] = useState({ name: '', email: '', phone: '', address: '', taxId: '', logoUrl: '' });
  const [items, setItems] = useState<LineItem[]>([{ id: 1, description: '', quantity: 1, unitPrice: 0 }]);
  const [taxRate, setTaxRate] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [currency, setCurrency] = useState('USD');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'unpaid' | 'paid' | 'pending' | 'overdue' | 'partially_paid' | 'not_applicable'>('unpaid');
  const [notes, setNotes] = useState('');
  const [editingDocumentId, setEditingDocumentId] = useState<string | null>(null);
  const [documentNumber, setDocumentNumber] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Load clients on mount
  useEffect(() => {
    const loadClients = async () => {
      try {
        setLoading(true);
        const dbClients = await invoiceService.getClients();
        setClients(dbClients as any[]);
      } catch (err) {
        console.error('Failed to load clients:', err);
      } finally {
        setLoading(false);
      }
    };
    const loadCompanyProfile = async () => {
      try {
        const profile = await invoiceService.getCompanyProfile();
        if (profile) {
          const company = { name: profile.name, email: profile.email, phone: profile.phone, address: profile.address, taxId: profile.tax_id, logoUrl: profile.logo_url };
          setIssuer(company);
          setSavedIssuer(company);
        }
      } catch (err) {
        console.error('Failed to load company profile:', err);
      }
    };
    loadClients();
    loadCompanyProfile();
  }, []);

  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0), [items]);
  const taxableSubtotal = Math.max(0, subtotal - discount);
  const tax = taxableSubtotal * (taxRate / 100);
  const total = taxableSubtotal + tax;

  const updateItem = (id: number, field: keyof LineItem, value: string) => {
    setItems((current) => current.map((item) => item.id === id
      ? { ...item, [field]: field === 'description' ? value : Math.max(0, Number(value) || 0) }
      : item));
  };

  const saveClient = async () => {
    if (!client.name.trim() || !client.email.trim()) {
      setError('Client name and email are required.');
      return;
    }
    try {
      setSaving(true);
      setError('');
      const newClient = await invoiceService.createClient({
        name: client.name,
        contact_person: client.contact_person,
        email: client.email,
        phone: client.phone,
        address: client.address,
        tax_id: client.tax_id,
      });
      setClients((current) => [...current, newClient as any]);
      setSelectedClientId(newClient.id);
      setSuccess('Client saved successfully!');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(`Failed to save client: ${getInvoiceErrorMessage(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const saveCompanyProfile = async () => {
    if (!issuer.name.trim()) {
      setError('Company name is required to save company details.');
      return;
    }
    try {
      setSaving(true);
      setError('');
      const company = {
        name: issuer.name.trim(),
        email: issuer.email.trim(),
        phone: issuer.phone.trim(),
        address: issuer.address.trim(),
        tax_id: issuer.taxId.trim(),
        logo_url: issuer.logoUrl.trim(),
      };
      await invoiceService.saveCompanyProfile(company);
      setSavedIssuer(issuer);
      setSuccess('Company details saved. They will be used for new invoices and quotations.');
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(`Failed to save company details: ${getInvoiceErrorMessage(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const selectClient = (id: string) => {
    setSelectedClientId(id);
    const selected = clients.find((entry) => entry.id === id);
    if (selected) {
      setClient({
        id: selected.id,
        name: selected.name,
        contact_person: selected.contact_person || '',
        email: selected.email,
        phone: selected.phone || '',
        address: selected.address || '',
        tax_id: selected.tax_id || '',
      });
    }
  };

  const resetForm = () => {
    const initial = createEmptyForm();
    setSelectedClientId('');
    setClient(initial.client);
    setIssuer(savedIssuer);
    setItems(initial.items);
    setTaxRate(initial.taxRate);
    setDiscount(initial.discount);
    setCurrency(initial.currency);
    setIssueDate(initial.issueDate);
    setDueDate(initial.dueDate);
    setPaymentStatus(initial.paymentStatus);
    setNotes(initial.notes);
    setEditingDocumentId(null);
    setDocumentNumber('');
  };

  const startEditDocument = async (document: any) => {
    const existingClient = clients.find((entry) => entry.id === document.client_id) ||
      (await invoiceService.getClient(document.client_id));

    const { lineItems } = (await invoiceService.getDocumentWithItems(document.id)) || { lineItems: [] };

    setEditingDocumentId(document.id);
    setDocumentNumber(document.document_number);
    setDocumentType(document.document_type);
    setSelectedClientId(document.client_id);
    setClient({
      name: existingClient?.name || '',
      contact_person: existingClient?.contact_person || '',
      email: existingClient?.email || '',
      phone: existingClient?.phone || '',
      address: existingClient?.address || '',
      tax_id: existingClient?.tax_id || '',
    });
    setIssuer({
      name: document.issuer_name || '',
      email: document.issuer_email || '',
      phone: document.issuer_phone || '',
      address: document.issuer_address || '',
      taxId: document.issuer_tax_id || '',
      logoUrl: issuer.logoUrl,
    });
    setItems(
      (lineItems || []).map((item: any) => ({
        id: item.id,
        description: item.description,
        quantity: Number(item.quantity || 0),
        unitPrice: Number(item.unit_price || 0),
      }))
    );
    setTaxRate(Number(document.tax_rate || 0));
    setDiscount(Number(document.discount || 0));
    setCurrency(document.currency || 'USD');
    setIssueDate(document.issue_date || new Date().toISOString().slice(0, 10));
    setDueDate(document.due_date || '');
    setPaymentStatus(document.payment_status || 'unpaid');
    setNotes(document.notes || '');
    setActiveTab('create');
  };

  const saveAndDownloadPdf = async () => {
    const activeClient = selectedClientId ? clients.find((entry) => entry.id === selectedClientId) : null;
    const displayClient = activeClient || (client as any);
    
    if (!issuer.name.trim() || !displayClient.name.trim() || !displayClient.email.trim()) {
      setError('Issuer name, client name, and client email are required.');
      return;
    }
    if (items.some((item) => !item.description.trim() || item.quantity <= 0 || item.unitPrice < 0)) {
      setError('Each line item needs a description, a positive quantity, and a valid price.');
      return;
    }

    try {
      setSaving(true);
      setError('');

      const company = {
        name: issuer.name.trim(),
        email: issuer.email.trim(),
        phone: issuer.phone.trim(),
        address: issuer.address.trim(),
        tax_id: issuer.taxId.trim(),
        logo_url: issuer.logoUrl.trim(),
      };
      await invoiceService.saveCompanyProfile(company);
      setSavedIssuer(issuer);

      let clientId = selectedClientId;
      if (!clientId) {
        const newClient = await invoiceService.createClient({
          name: displayClient.name,
          contact_person: displayClient.contact_person || '',
          email: displayClient.email,
          phone: displayClient.phone || '',
          address: displayClient.address || '',
          tax_id: displayClient.tax_id || '',
        });
        clientId = newClient.id;
        setClients((current) => [...current, newClient as any]);
        setSelectedClientId(clientId);
      }

      const resolvedDocumentNumber = editingDocumentId && documentNumber ? documentNumber : createDocumentNumber(documentType, issueDate);
      const payload = {
        client_id: clientId,
        document_type: documentType,
        document_number: resolvedDocumentNumber,
        issue_date: issueDate,
        due_date: dueDate || undefined,
        currency,
        subtotal,
        discount,
        tax_rate: taxRate,
        tax_amount: tax,
        total_amount: total,
        payment_status: paymentStatus,
        notes,
        issuer_name: issuer.name,
        issuer_email: issuer.email,
        issuer_phone: issuer.phone,
        issuer_address: issuer.address,
        issuer_tax_id: issuer.taxId,
      };

      const lineData = items.map((item) => ({
        id: typeof item.id === 'string' ? item.id : undefined,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        line_total: item.quantity * item.unitPrice,
      }));

      if (editingDocumentId) {
        await invoiceService.updateDocument(editingDocumentId, payload, lineData as any);
        setSuccess(`${documentType === 'invoice' ? 'Invoice' : 'Quotation'} updated successfully!`);
      } else {
        await invoiceService.createDocument(payload as any, lineData as any);
        setSuccess(`${documentType === 'invoice' ? 'Invoice' : 'Quotation'} saved to database!`);
      }

      setDocumentNumber(resolvedDocumentNumber);

      // Generate and download professional PDF
      const pdf = new jsPDF();
      const headerTop = 15;
      const headerLeft = 20;
      const logoSize = 30;
      const titleX = issuer.logoUrl ? headerLeft + logoSize + 10 : headerLeft;
      let currentY = headerTop;

      // Add logo if provided
      if (issuer.logoUrl) {
        try {
          pdf.addImage(issuer.logoUrl, 'PNG', headerLeft, headerTop, logoSize, logoSize);
        } catch (err) {
          console.warn('Failed to load logo:', err);
        }
      }

      // Header with company info and document title
      pdf.setFontSize(20);
      pdf.setTextColor(88, 28, 135);
      pdf.text(documentType === 'invoice' ? 'INVOICE' : 'QUOTATION', titleX, issuer.logoUrl ? headerTop + 13 : headerTop + 5);
      
      pdf.setFontSize(10);
      pdf.setTextColor(75, 85, 99);
      pdf.text(documentNumber, 190, currentY, { align: 'right' });
      pdf.text(`Issue Date: ${issueDate}`, 190, currentY + 7, { align: 'right' });
      if (dueDate) pdf.text(`Due Date: ${dueDate}`, 190, currentY + 14, { align: 'right' });
      
      currentY = issuer.logoUrl ? headerTop + logoSize + 10 : headerTop + 25;

      // Horizontal divider
      pdf.setDrawColor(200, 200, 200);
      pdf.line(20, currentY, 190, currentY);
      currentY += 8;

      // Two-column layout: From and Bill To
      pdf.setTextColor(88, 28, 135);
      pdf.setFontSize(10);
      pdf.text('FROM', 20, currentY);
      pdf.text('BILL TO', 110, currentY);
      currentY += 6;

      // From (Issuer) info
      pdf.setTextColor(17, 24, 39);
      pdf.setFontSize(11);
      pdf.text(issuer.name, 20, currentY);
      currentY += 6;
      
      pdf.setFontSize(9);
      pdf.setTextColor(75, 85, 99);
      const issuerLines = [issuer.address, issuer.email, issuer.phone, issuer.taxId ? `Tax ID: ${issuer.taxId}` : ''].filter(Boolean);
      issuerLines.forEach((line) => {
        pdf.text(line, 20, currentY);
        currentY += 5;
      });

      // Reset for Bill To column
      let billToY = currentY - (issuerLines.length * 5);
      pdf.setTextColor(17, 24, 39);
      pdf.setFontSize(11);
      pdf.text(displayClient.name, 110, billToY);
      billToY += 6;

      pdf.setFontSize(9);
      pdf.setTextColor(75, 85, 99);
      const clientLines = [
        displayClient.contact_person,
        displayClient.address,
        displayClient.email,
        displayClient.phone,
        displayClient.tax_id ? `Tax ID: ${displayClient.tax_id}` : ''
      ].filter(Boolean);
      clientLines.forEach((line) => {
        pdf.text(line, 110, billToY);
        billToY += 5;
      });

      currentY = Math.max(currentY, billToY) + 5;

      // Line items table
      autoTable(pdf, {
        startY: currentY,
        head: [['Description', 'Quantity', 'Unit Price', 'Amount']],
        body: items.map((item) => [
          item.description,
          item.quantity.toString(),
          money(item.unitPrice, currency),
          money(item.quantity * item.unitPrice, currency)
        ]),
        theme: 'grid',
        headStyles: {
          fillColor: [88, 28, 135],
          textColor: [255, 255, 255],
          fontSize: 10,
          fontStyle: 'bold',
          halign: 'left'
        },
        bodyStyles: {
          fontSize: 9,
          textColor: [17, 24, 39]
        },
        footStyles: {
          fontSize: 9,
          textColor: [17, 24, 39]
        },
        columnStyles: {
          1: { halign: 'right' },
          2: { halign: 'right' },
          3: { halign: 'right' }
        },
        margin: { left: 20, right: 20 }
      });

      const finalY = (pdf as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 100;
      const summaryX = 135;
      let summaryY = finalY + 10;

      // Summary section
      pdf.setTextColor(75, 85, 99);
      pdf.setFontSize(9);
      
      // Subtotal
      pdf.text('Subtotal:', summaryX, summaryY);
      pdf.text(money(subtotal, currency), 190, summaryY, { align: 'right' });
      summaryY += 6;

      // Discount
      if (discount > 0) {
        pdf.text(`Discount:`, summaryX, summaryY);
        pdf.text(`-${money(discount, currency)}`, 190, summaryY, { align: 'right' });
        summaryY += 6;
      }

      // Tax
      if (taxRate > 0) {
        pdf.text(`Tax (${taxRate}%):`, summaryX, summaryY);
        pdf.text(money(tax, currency), 190, summaryY, { align: 'right' });
        summaryY += 6;
      }

      // Total (highlighted)
      pdf.setDrawColor(88, 28, 135);
      pdf.line(summaryX, summaryY - 3, 190, summaryY - 3);
      pdf.setFontSize(12);
      pdf.setTextColor(17, 24, 39);
      pdf.text('TOTAL:', summaryX, summaryY + 4);
      pdf.text(money(total, currency), 190, summaryY + 4, { align: 'right' });

      // Status and notes
      summaryY += 12;
      pdf.setFontSize(9);
      pdf.setTextColor(75, 85, 99);
      pdf.text(`Status: ${paymentStatus.toUpperCase()}`, 20, summaryY);

      if (notes.trim()) {
        summaryY += 8;
        pdf.setTextColor(88, 28, 135);
        pdf.setFontSize(9);
        pdf.text('Notes:', 20, summaryY);
        summaryY += 5;
        pdf.setTextColor(75, 85, 99);
        pdf.setFontSize(8);
        const wrappedNotes = pdf.splitTextToSize(notes, 170);
        pdf.text(wrappedNotes, 20, summaryY);
      }

      // Footer
      pdf.setFontSize(8);
      pdf.setTextColor(150, 150, 150);
      pdf.text(`Generated on ${new Date().toLocaleString()}`, 20, 280);
      pdf.text('Thank you for your business!', 190, 280, { align: 'right' });

      const safeName = displayClient.name.trim().replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '');
      pdf.save(`${documentNumber}-${safeName}.pdf`);

      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(`Failed to save ${documentType}: ${getInvoiceErrorMessage(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full overflow-hidden rounded-3xl border border-gray-200 bg-white p-3 shadow-sm space-y-6 sm:p-4 md:p-6 lg:p-8">
      {/* Tab Navigation */}
      <div className="flex gap-2 border-b border-gray-200">
        <button
          onClick={() => setActiveTab('create')}
          className={`px-4 py-3 font-semibold flex items-center gap-2 border-b-2 transition ${
            activeTab === 'create'
              ? 'border-purple-600 text-purple-600'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          <FileText className="h-4 w-4" />
          Create Document
        </button>
        <button
          onClick={() => setActiveTab('list')}
          className={`px-4 py-3 font-semibold flex items-center gap-2 border-b-2 transition ${
            activeTab === 'list'
              ? 'border-purple-600 text-purple-600'
              : 'border-transparent text-gray-600 hover:text-gray-900'
          }`}
        >
          <List className="h-4 w-4" />
          Invoices & Quotes
        </button>
      </div>

      {/* Create Document Tab */}
      {activeTab === 'create' && (
        <section className="rounded-xl border border-purple-100 bg-gradient-to-br from-purple-50 via-white to-amber-50 p-4 sm:p-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2 text-purple-700"><FileText className="h-5 w-5" /><span className="text-xs font-bold uppercase tracking-wider">Billing workspace</span></div>
              <h2 className="mt-1 text-xl font-bold text-gray-900">{editingDocumentId ? 'Edit an invoice or quotation' : 'Create an invoice or quotation'}</h2>
              <p className="mt-1 text-sm text-gray-500">{editingDocumentId ? 'Update the selected saved document.' : 'Create documents and save them to your database for tracking.'}</p>
            </div>
            <div className="flex items-center gap-2">
              {editingDocumentId && (
                <button
                  onClick={resetForm}
                  className="rounded-md border border-gray-200 bg-white px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                >
                  Cancel edit
                </button>
              )}
              <div className="flex rounded-lg border border-purple-200 bg-white p-1">
                {(['invoice', 'quotation'] as DocumentType[]).map((type) => <button key={type} onClick={() => setDocumentType(type)} className={`rounded-md px-3 py-2 text-sm font-semibold capitalize ${documentType === type ? 'bg-purple-600 text-white' : 'text-gray-600 hover:bg-purple-50'}`}>{type}</button>)}
              </div>
            </div>
          </div>
          {error && <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 flex gap-2"><AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />{error}</div>}
          {success && <div className="mb-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700 flex gap-2"><CheckCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />{success}</div>}
          <div className="grid gap-5 xl:grid-cols-[1fr_1.4fr]">
            <div className="space-y-4">
              <div className="rounded-lg border border-gray-200 bg-white p-4">
                <h3 className="mb-3 font-semibold text-gray-900">Client</h3>
                <select value={selectedClientId} onChange={(event) => selectClient(event.target.value)} className={`${inputClass} mb-3`}><option value="">New client</option>{clients.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}</select>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input className={inputClass} placeholder="Client or company name *" value={client.name} onChange={(e) => setClient({ ...client, name: e.target.value })} />
                  <input className={inputClass} placeholder="Contact person" value={client.contact_person} onChange={(e) => setClient({ ...client, contact_person: e.target.value })} />
                  <input className={inputClass} type="email" placeholder="Email *" value={client.email} onChange={(e) => setClient({ ...client, email: e.target.value })} />
                  <input className={inputClass} placeholder="Phone" value={client.phone} onChange={(e) => setClient({ ...client, phone: e.target.value })} />
                  <input className={`${inputClass} sm:col-span-2`} placeholder="Address" value={client.address} onChange={(e) => setClient({ ...client, address: e.target.value })} />
                  <input className={inputClass} placeholder="Tax / registration ID" value={client.tax_id} onChange={(e) => setClient({ ...client, tax_id: e.target.value })} />
                </div>
                {!selectedClientId && <button onClick={saveClient} disabled={saving} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-purple-700 hover:text-purple-900 disabled:opacity-50"><Plus className="h-4 w-4" />{saving ? 'Saving...' : 'Save client'}</button>}
              </div>
              <div className="rounded-lg border border-gray-200 bg-white p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="font-semibold text-gray-900">Issuer / Company</h3>
                  <button onClick={saveCompanyProfile} disabled={saving} className="inline-flex items-center gap-2 text-sm font-semibold text-purple-700 hover:text-purple-900 disabled:opacity-50">
                    <CheckCircle className="h-4 w-4" />Save company details
                  </button>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <input className={inputClass} placeholder="Company name *" value={issuer.name} onChange={(e) => setIssuer({ ...issuer, name: e.target.value })} />
                  <input className={inputClass} placeholder="Email" value={issuer.email} onChange={(e) => setIssuer({ ...issuer, email: e.target.value })} />
                  <input className={inputClass} placeholder="Phone" value={issuer.phone} onChange={(e) => setIssuer({ ...issuer, phone: e.target.value })} />
                  <input className={inputClass} placeholder="Tax / registration ID" value={issuer.taxId} onChange={(e) => setIssuer({ ...issuer, taxId: e.target.value })} />
                  <input className={`${inputClass} sm:col-span-2`} placeholder="Company address" value={issuer.address} onChange={(e) => setIssuer({ ...issuer, address: e.target.value })} />
                  <input className={`${inputClass} sm:col-span-2`} placeholder="Company logo URL (optional)" value={issuer.logoUrl} onChange={(e) => setIssuer({ ...issuer, logoUrl: e.target.value })} />
                  {issuer.logoUrl && (
                    <div className="sm:col-span-2 p-2 bg-gray-50 rounded border border-gray-200">
                      <p className="text-xs text-gray-600 mb-2">Logo preview:</p>
                      <img src={issuer.logoUrl} alt="Logo" className="h-16 object-contain" onError={(e) => (e.currentTarget.style.display = 'none')} />
                    </div>
                  )}
                </div>
              </div>
            </div>
            <div className="rounded-lg border border-gray-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold text-gray-900">Line items</h3><button onClick={() => setItems([...items, { id: Date.now(), description: '', quantity: 1, unitPrice: 0 }])} className="inline-flex items-center gap-1 text-sm font-semibold text-purple-700"><Plus className="h-4 w-4" />Add item</button></div>
              <div className="space-y-2">{items.map((item) => <div key={item.id} className="grid grid-cols-[1fr_64px_100px_32px] gap-2"><input className={inputClass} placeholder="Description" value={item.description} onChange={(e) => updateItem(item.id, 'description', e.target.value)} /><input className={inputClass} type="number" min="1" placeholder="Qty" value={item.quantity} onChange={(e) => updateItem(item.id, 'quantity', e.target.value)} /><input className={inputClass} type="number" min="0" step="0.01" placeholder="Price" value={item.unitPrice} onChange={(e) => updateItem(item.id, 'unitPrice', e.target.value)} /><button aria-label="Remove item" onClick={() => items.length > 1 && setItems(items.filter((entry) => entry.id !== item.id))} className="flex items-center justify-center text-gray-400 hover:text-red-600"><Trash2 className="h-4 w-4" /></button></div>)}</div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <input className={inputClass} type="number" min="0" step="0.01" placeholder="Tax %" value={taxRate} onChange={(e) => setTaxRate(Math.max(0, Number(e.target.value)))} />
                <input className={inputClass} type="number" min="0" step="0.01" placeholder="Discount" value={discount} onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))} />
                <select className={inputClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((entry) => <option key={entry.code} value={entry.code}>{entry.code} - {entry.name}</option>)}</select>
                <select className={inputClass} value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as any)}><option value="unpaid">Unpaid</option><option value="paid">Paid</option><option value="pending">Pending</option><option value="not_applicable">Not applicable</option></select>
                <input className={inputClass} type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} /><input className={inputClass} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                <textarea className={`${inputClass} sm:col-span-2`} rows={2} placeholder="Notes or payment terms" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </div>
              <div className="mt-5 border-t border-gray-100 pt-4 text-sm"><div className="flex justify-between text-gray-500"><span>Subtotal</span><span>{money(subtotal, currency)}</span></div><div className="mt-1 flex justify-between text-gray-500"><span>Tax</span><span>{money(tax, currency)}</span></div><div className="mt-2 flex justify-between text-lg font-bold text-gray-900"><span>Total</span><span>{money(total, currency)}</span></div></div>
              <button onClick={saveAndDownloadPdf} disabled={saving || loading} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-purple-600 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"><Download className="h-4 w-4" />{saving ? (editingDocumentId ? 'Updating document...' : 'Saving and downloading...') : editingDocumentId ? `Update ${documentType}` : `Save & Download ${documentType} PDF`}</button>
            </div>
          </div>
        </section>
      )}

      {/* List Tab */}
      {activeTab === 'list' && (
        <div className="bg-white rounded-xl border border-purple-100 p-4 sm:p-6">
          <InvoiceList onEditDocument={startEditDocument} />
        </div>
      )}

    </div>
  );
}