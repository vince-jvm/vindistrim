import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAppContext } from '@/contexts/AppContext';
import { supabase } from '@/lib/supabase';
import { CURRENCIES } from '@/lib/currency';
import { MARKETING_STUDIO_PLANS } from '@/lib/marketingStudioPlans';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { createDocumentNumber, getInvoiceErrorMessage, invoiceService, type BillingDocument } from '@/services/invoiceService';
import {
  isUserAdmin,
  grantAdminPrivilege,
  removeAdminPrivilege,
  adminResetUserPassword,
  adminDeleteUserAccount,
  deleteStoreByAdmin,
  deleteTVChannelByAdmin,
  deleteInteractiveServiceRoomByAdmin,
  approveSubscription,
  rejectSubscription,
  setUserSubscriptionByAdmin,
  normalizeSubscriptionPlan,
  type SubscriptionTier,
  getPendingSubscriptionRequests,
  getAllUsers,
  getAllStores,
  getAllTVChannels,
  getAllInteractiveServiceRooms,
  getAllOrders,
  getAllPayments,
  SUBSCRIPTION_PLANS,
} from '@/lib/adminService';
import StoreManagement from './StoreManagement';
import EducationSchoolManagement from './EducationSchoolManagement';
import BillingReportingDashboard from '@/components/BillingReportingDashboard';
import InvoiceList from '@/components/InvoiceList';
import {
  Shield, Users, Radio, Zap, Settings, Search, Filter, ChevronDown,
  MoreHorizontal, Edit3, Trash2, Eye, Ban, Check, X, RefreshCw,
  ShoppingBag, Crown, Lock, AlertTriangle, Download,
  Plus, ChevronRight, Calendar, User, Mail, Phone, TrendingUp, BarChart3,
  Cpu, HardDrive, Database, Globe, Activity, LogOut, CheckCircle, FileText,
  AlertCircle, Upload, Video, Bot
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';
import { DEFAULT_BRANDING, fetchBrandingSettings, updateBrandingSettings, uploadBrandingLogo, type BrandingSettings } from '@/lib/branding';
import PrivacyPolicyManagement from './PrivacyPolicyManagement';
import AdminMarketingUsageLimits from './AdminMarketingUsageLimits';

interface UserWithSub {
  id: string;
  name: string;
  email: string;
  role: string;
  subscription: string;
  is_admin?: boolean;
  created_at: string;
  subscription_ends_at?: string;
}

interface AdminRoom {
  id: string;
  room_code: string;
  title: string | null;
  host_name: string | null;
  host_email: string | null;
  is_active: boolean;
  is_permanent: boolean;
  participant_count: number | null;
}

type DocumentType = 'invoice' | 'quotation';
type AdminBillingView = 'create' | 'list' | 'reports';

interface BillingClient {
  id: string;
  name: string;
  contact_person: string;
  email: string;
  phone: string;
  address: string;
  tax_id: string;
}

interface BillingLineItem {
  id: number | string;
  description: string;
  quantity: number;
  unitPrice: number;
}

const adminBillingInputClass = 'w-full rounded-lg border border-gray-700 bg-gray-800 px-3 py-2 text-sm text-white outline-none transition focus:border-cyan-500 focus:ring-2 focus:ring-cyan-500/20';

const AdminBillingWorkspace: React.FC = () => {
  const [documentType, setDocumentType] = useState<DocumentType>('invoice');
  const [billingView, setBillingView] = useState<AdminBillingView>('create');
  const [editingDocumentId, setEditingDocumentId] = useState<string | null>(null);
  const [documentNumber, setDocumentNumber] = useState('');
  const [clients, setClients] = useState<BillingClient[]>([]);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [client, setClient] = useState<Omit<BillingClient, 'id'>>({
    name: '', contact_person: '', email: '', phone: '', address: '', tax_id: '',
  });
  const [issuer, setIssuer] = useState({ name: '', email: '', phone: '', address: '', taxId: '', logoUrl: '' });
  const [items, setItems] = useState<BillingLineItem[]>([{ id: 1, description: '', quantity: 1, unitPrice: 0 }]);
  const [taxRate, setTaxRate] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [currency, setCurrency] = useState('USD');
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState('');
  const [paymentStatus, setPaymentStatus] = useState<'unpaid' | 'paid' | 'pending' | 'overdue' | 'partially_paid' | 'not_applicable'>('unpaid');
  const [notes, setNotes] = useState('');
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
    loadClients();
  }, []);

  const subtotal = useMemo(() => items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0), [items]);
  const taxableSubtotal = Math.max(0, subtotal - discount);
  const tax = taxableSubtotal * (taxRate / 100);
  const total = taxableSubtotal + tax;

  const money = (value: number, code: string) => new Intl.NumberFormat('en-US', { style: 'currency', currency: code, maximumFractionDigits: 2 }).format(value);

  const updateItem = (id: number, field: keyof BillingLineItem, value: string) => {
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

  const selectClient = (id: string) => {
    setSelectedClientId(id);
    const selected = clients.find((entry) => entry.id === id);
    if (selected) {
      setClient({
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
    setEditingDocumentId(null);
    setDocumentNumber('');
    setSelectedClientId('');
    setClient({ name: '', contact_person: '', email: '', phone: '', address: '', tax_id: '' });
    setIssuer({ name: '', email: '', phone: '', address: '', taxId: '', logoUrl: '' });
    setItems([{ id: Date.now(), description: '', quantity: 1, unitPrice: 0 }]);
    setTaxRate(0);
    setDiscount(0);
    setCurrency('USD');
    setIssueDate(new Date().toISOString().slice(0, 10));
    setDueDate('');
    setPaymentStatus('unpaid');
    setNotes('');
    setError('');
    setSuccess('');
    setBillingView('create');
  };

  const startEditDocument = async (document: BillingDocument) => {
    try {
      setLoading(true);
      setError('');
      const existingClient = clients.find((entry) => entry.id === document.client_id)
        || await invoiceService.getClient(document.client_id);
      const documentDetails = await invoiceService.getDocumentWithItems(document.id);
      if (!documentDetails) throw new Error('Document details could not be loaded.');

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
      setItems(documentDetails.lineItems.map((item) => ({
        id: item.id,
        description: item.description,
        quantity: Number(item.quantity || 0),
        unitPrice: Number(item.unit_price || 0),
      })));
      setTaxRate(Number(document.tax_rate || 0));
      setDiscount(Number(document.discount || 0));
      setCurrency(document.currency || 'USD');
      setIssueDate(document.issue_date || new Date().toISOString().slice(0, 10));
      setDueDate(document.due_date || '');
      setPaymentStatus(document.payment_status || 'unpaid');
      setNotes(document.notes || '');
      setBillingView('create');
    } catch (err) {
      setError(`Failed to load document: ${getInvoiceErrorMessage(err)}`);
    } finally {
      setLoading(false);
    }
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

      // Create or update client if not selected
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

      const docNumber = editingDocumentId && documentNumber
        ? documentNumber
        : createDocumentNumber(documentType, issueDate);
      const documentData = {
        client_id: clientId,
        document_type: documentType,
        document_number: docNumber,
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
      const lineItems = items.map((item) => ({
        id: typeof item.id === 'string' ? item.id : crypto.randomUUID(),
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        line_total: item.quantity * item.unitPrice,
      }));

      if (editingDocumentId) {
        await invoiceService.updateDocument(editingDocumentId, documentData, lineItems);
        setSuccess(`${documentType === 'invoice' ? 'Invoice' : 'Quotation'} updated successfully!`);
      } else {
        await invoiceService.createDocument(documentData, lineItems);
        setSuccess(`${documentType === 'invoice' ? 'Invoice' : 'Quotation'} saved to database!`);
      }
      setDocumentNumber(docNumber);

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
      pdf.setTextColor(14, 116, 144);
      pdf.text(documentType === 'invoice' ? 'INVOICE' : 'QUOTATION', titleX, issuer.logoUrl ? headerTop + 13 : headerTop + 5);
      
      pdf.setFontSize(10);
      pdf.setTextColor(75, 85, 99);
      pdf.text(docNumber, 190, currentY, { align: 'right' });
      pdf.text(`Issue Date: ${issueDate}`, 190, currentY + 7, { align: 'right' });
      if (dueDate) pdf.text(`Due Date: ${dueDate}`, 190, currentY + 14, { align: 'right' });
      
      currentY = issuer.logoUrl ? headerTop + logoSize + 10 : headerTop + 25;

      // Horizontal divider
      pdf.setDrawColor(200, 200, 200);
      pdf.line(20, currentY, 190, currentY);
      currentY += 8;

      // Two-column layout: From and Bill To
      pdf.setTextColor(14, 116, 144);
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
          fillColor: [14, 116, 144],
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
      pdf.setDrawColor(14, 116, 144);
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
        pdf.setTextColor(14, 116, 144);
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
      pdf.save(`${docNumber}-${safeName}.pdf`);

      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(`Failed to ${editingDocumentId ? 'update' : 'save'} ${documentType}: ${getInvoiceErrorMessage(err)}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="w-full overflow-hidden rounded-3xl border border-gray-800 bg-gray-900/70 p-3 shadow-sm space-y-6 sm:p-4 md:p-6 lg:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-cyan-400"><FileText className="h-5 w-5" /><span className="text-xs font-bold uppercase tracking-wider">Admin Billing</span></div>
          <h2 className="mt-1 text-xl font-bold text-white">{billingView === 'reports' ? 'Financial Reports' : billingView === 'list' ? 'Invoices & Quotes' : editingDocumentId ? 'Edit an invoice or quote' : 'Create a quote or invoice'}</h2>
          <p className="mt-1 text-sm text-gray-400">{billingView === 'reports' ? 'Review invoice, payment, and revenue summaries.' : billingView === 'list' ? 'Update document status, edit details, or remove documents.' : editingDocumentId ? 'Update the selected saved document.' : 'Create documents and save them to your database for tracking.'}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-800 pb-3" role="tablist" aria-label="Billing views">
        <button
          type="button"
          role="tab"
          aria-selected={billingView === 'create'}
          onClick={() => setBillingView('create')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${billingView === 'create' ? 'bg-cyan-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
        >
          Create Document
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={billingView === 'list'}
          onClick={() => setBillingView('list')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${billingView === 'list' ? 'bg-cyan-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
        >
          Invoices &amp; Quotes
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={billingView === 'reports'}
          onClick={() => setBillingView('reports')}
          className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${billingView === 'reports' ? 'bg-cyan-600 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700'}`}
        >
          Financial Reports
        </button>
        {billingView === 'create' && (
          <div className="ml-auto flex overflow-hidden rounded-lg border border-gray-700 bg-gray-800">
            {(['invoice', 'quotation'] as DocumentType[]).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setDocumentType(type)}
                className={`px-3 py-2 text-sm font-semibold capitalize transition ${documentType === type ? 'bg-cyan-600 text-white' : 'text-gray-300 hover:bg-gray-700'}`}
              >
                {type}
              </button>
            ))}
          </div>
        )}
      </div>

      {billingView === 'reports' ? (
        <div className="rounded-xl bg-white p-3 text-gray-900 shadow-sm sm:p-5">
          <BillingReportingDashboard />
        </div>
      ) : billingView === 'list' ? (
        <div className="rounded-xl bg-white p-3 text-gray-900 shadow-sm sm:p-5">
          <InvoiceList onEditDocument={startEditDocument} />
        </div>
      ) : (
        <>
      {editingDocumentId && (
        <div className="flex justify-end">
          <button type="button" onClick={resetForm} className="rounded-lg border border-gray-700 px-3 py-2 text-sm font-semibold text-gray-300 hover:bg-gray-800">
            Cancel edit
          </button>
        </div>
      )}
      {error && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300 flex gap-2"><AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />{error}</div>}
      {success && <div className="rounded-lg border border-green-500/30 bg-green-500/10 px-3 py-2 text-sm text-green-300 flex gap-2"><CheckCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />{success}</div>}

      <div className="grid gap-5 xl:grid-cols-[1fr_1.5fr]">
        <div className="space-y-4">
          <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-4">
            <h3 className="mb-3 font-semibold text-white">Client</h3>
            <select value={selectedClientId} onChange={(event) => selectClient(event.target.value)} className={`${adminBillingInputClass} mb-3`}>
              <option value="">New client</option>
              {clients.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </select>
            <div className="grid gap-3 sm:grid-cols-2">
              <input className={adminBillingInputClass} placeholder="Client or company name *" value={client.name} onChange={(e) => setClient({ ...client, name: e.target.value })} />
              <input className={adminBillingInputClass} placeholder="Contact person" value={client.contact_person} onChange={(e) => setClient({ ...client, contact_person: e.target.value })} />
              <input className={adminBillingInputClass} type="email" placeholder="Email *" value={client.email} onChange={(e) => setClient({ ...client, email: e.target.value })} />
              <input className={adminBillingInputClass} placeholder="Phone" value={client.phone} onChange={(e) => setClient({ ...client, phone: e.target.value })} />
              <input className={`${adminBillingInputClass} sm:col-span-2`} placeholder="Address" value={client.address} onChange={(e) => setClient({ ...client, address: e.target.value })} />
              <input className={adminBillingInputClass} placeholder="Tax / registration ID" value={client.tax_id} onChange={(e) => setClient({ ...client, tax_id: e.target.value })} />
            </div>
            {!selectedClientId && (
              <button onClick={saveClient} disabled={saving} className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-cyan-400 hover:text-cyan-300 disabled:opacity-50">
                <Plus className="h-4 w-4" />{saving ? 'Saving...' : 'Save client'}
              </button>
            )}
          </div>

          <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-4">
            <h3 className="mb-3 font-semibold text-white">Issuer / company</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <input className={adminBillingInputClass} placeholder="Company name *" value={issuer.name} onChange={(e) => setIssuer({ ...issuer, name: e.target.value })} />
              <input className={adminBillingInputClass} placeholder="Email" value={issuer.email} onChange={(e) => setIssuer({ ...issuer, email: e.target.value })} />
              <input className={adminBillingInputClass} placeholder="Phone" value={issuer.phone} onChange={(e) => setIssuer({ ...issuer, phone: e.target.value })} />
              <input className={adminBillingInputClass} placeholder="Tax / registration ID" value={issuer.taxId} onChange={(e) => setIssuer({ ...issuer, taxId: e.target.value })} />
              <input className={`${adminBillingInputClass} sm:col-span-2`} placeholder="Company address" value={issuer.address} onChange={(e) => setIssuer({ ...issuer, address: e.target.value })} />
              <input className={`${adminBillingInputClass} sm:col-span-2`} placeholder="Company logo URL (optional)" value={issuer.logoUrl} onChange={(e) => setIssuer({ ...issuer, logoUrl: e.target.value })} />
              {issuer.logoUrl && (
                <div className="sm:col-span-2 p-2 bg-gray-800 rounded border border-gray-700">
                  <p className="text-xs text-gray-400 mb-2">Logo preview:</p>
                  <img src={issuer.logoUrl} alt="Logo" className="h-16 object-contain" onError={(e) => (e.currentTarget.style.display = 'none')} />
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-gray-800 bg-gray-950/60 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="font-semibold text-white">Line items</h3>
            <button onClick={() => setItems([...items, { id: Date.now(), description: '', quantity: 1, unitPrice: 0 }])} className="inline-flex items-center gap-1 text-sm font-semibold text-cyan-400 hover:text-cyan-300">
              <Plus className="h-4 w-4" />Add item
            </button>
          </div>

          <div className="space-y-2">
            {items.map((item) => (
              <div key={item.id} className="grid grid-cols-[1fr_64px_100px_32px] gap-2">
                <input className={adminBillingInputClass} placeholder="Description" value={item.description} onChange={(e) => updateItem(item.id, 'description', e.target.value)} />
                <input className={adminBillingInputClass} type="number" min="1" placeholder="Qty" value={item.quantity} onChange={(e) => updateItem(item.id, 'quantity', e.target.value)} />
                <input className={adminBillingInputClass} type="number" min="0" step="0.01" placeholder="Price" value={item.unitPrice} onChange={(e) => updateItem(item.id, 'unitPrice', e.target.value)} />
                <button aria-label="Remove item" onClick={() => items.length > 1 && setItems(items.filter((entry) => entry.id !== item.id))} className="flex items-center justify-center text-gray-400 hover:text-red-400">
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <input className={adminBillingInputClass} type="number" min="0" step="0.01" placeholder="Tax %" value={taxRate} onChange={(e) => setTaxRate(Math.max(0, Number(e.target.value)))} />
            <input className={adminBillingInputClass} type="number" min="0" step="0.01" placeholder="Discount" value={discount} onChange={(e) => setDiscount(Math.max(0, Number(e.target.value)))} />
            <select className={adminBillingInputClass} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((entry) => (
                <option key={entry.code} value={entry.code}>{entry.code} - {entry.name}</option>
              ))}
            </select>
            <select className={adminBillingInputClass} value={paymentStatus} onChange={(e) => setPaymentStatus(e.target.value as any)}>
              <option value="unpaid">Unpaid</option>
              <option value="paid">Paid</option>
              <option value="pending">Pending</option>
              <option value="not_applicable">Not applicable</option>
            </select>
            <input className={adminBillingInputClass} type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            <input className={adminBillingInputClass} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            <textarea className={`${adminBillingInputClass} sm:col-span-2`} rows={2} placeholder="Notes or payment terms" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <div className="mt-5 border-t border-gray-800 pt-4 text-sm">
            <div className="flex justify-between text-gray-400"><span>Subtotal</span><span>{money(subtotal, currency)}</span></div>
            <div className="mt-1 flex justify-between text-gray-400"><span>Tax</span><span>{money(tax, currency)}</span></div>
            <div className="mt-2 flex justify-between text-lg font-bold text-white"><span>Total</span><span>{money(total, currency)}</span></div>
          </div>

          <button onClick={saveAndDownloadPdf} disabled={saving || loading} className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-600 px-4 py-3 text-sm font-semibold text-white hover:bg-cyan-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed">
            <Download className="h-4 w-4" />{saving ? (editingDocumentId ? 'Updating and downloading...' : 'Saving and downloading...') : editingDocumentId ? `Update & Download ${documentType} PDF` : `Save & Download ${documentType} PDF`}
          </button>
        </div>
      </div>
        </>
      )}
    </div>
  );
};

export type AdminPanelTab = 'dashboard' | 'education' | 'users' | 'ad-usage' | 'stores' | 'channels' | 'rooms' | 'orders' | 'payments' | 'subscriptions' | 'security' | 'billing' | 'branding' | 'privacy-policy';

interface AdminPanelEnhancedProps {
  initialTab?: AdminPanelTab;
}

const AdminPanelEnhanced: React.FC<AdminPanelEnhancedProps> = ({ initialTab = 'dashboard' }) => {
  const { user, profile } = useAuth();
  const { setCurrentView } = useAppContext();
  const [isAdmin, setIsAdmin] = useState(false);
  const isSuperAdmin = profile?.role === 'super_admin' || profile?.role === 'super';
  const [activeTab, setActiveTab] = useState<AdminPanelTab>(initialTab);
  const [branding, setBranding] = useState<BrandingSettings>(DEFAULT_BRANDING);
  const [savingBranding, setSavingBranding] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  
  // Data states
  const [users, setUsers] = useState<UserWithSub[]>([]);
  const [stores, setStores] = useState<any[]>([]);
  const [channels, setChannels] = useState<any[]>([]);
  const [rooms, setRooms] = useState<AdminRoom[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [pendingSubscriptions, setPendingSubscriptions] = useState<any[]>([]);
  
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  // Modal states
  const [editingUser, setEditingUser] = useState<UserWithSub | null>(null);
  const [editRole, setEditRole] = useState('');
  const [grantingAdmin, setGrantingAdmin] = useState(false);
  const [selectedSubscription, setSelectedSubscription] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [editingSubscriptions, setEditingSubscriptions] = useState<Record<string, SubscriptionTier>>({});
  const [updatingSubscriptionFor, setUpdatingSubscriptionFor] = useState<string | null>(null);
  const [resettingPasswordFor, setResettingPasswordFor] = useState<string | null>(null);
  const [deletingUserFor, setDeletingUserFor] = useState<string | null>(null);
  const [deletingChannelFor, setDeletingChannelFor] = useState<string | null>(null);
  const [deletingStoreFor, setDeletingStoreFor] = useState<string | null>(null);
  const [deletingRoomFor, setDeletingRoomFor] = useState<string | null>(null);

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  // Check admin status
  useEffect(() => {
    const checkAdmin = async () => {
      if (!user?.id) return;
      const admin = await isUserAdmin(user.id, user.email);
      setIsAdmin(admin);
      if (!admin) {
        toast({ title: 'Access Denied', description: 'You must be an admin to access this panel.' });
      }
    };
    checkAdmin();
  }, [user?.id, user?.email]);

  // Fetch all data
  const fetchAllData = async () => {
    if (!user?.id) return;
    setLoading(true);
    try {
      const [usersData, storesData, channelsData, roomsData, ordersData, paymentsData, subsData] = await Promise.all([
        getAllUsers(),
        getAllStores(),
        getAllTVChannels(),
        getAllInteractiveServiceRooms(user.id),
        getAllOrders(),
        getAllPayments(),
        getPendingSubscriptionRequests(),
      ]);

      setUsers(usersData);
      setStores(storesData);
      setChannels(channelsData);
      setRooms(roomsData);
      setOrders(ordersData);
      setPayments(paymentsData);
      setPendingSubscriptions(subsData);
    } catch (err) {
      console.error('Error fetching data:', err);
      toast({ title: 'Error', description: 'Failed to load data', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isAdmin) fetchAllData();
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    fetchBrandingSettings().then(setBranding);
  }, [isAdmin]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-gray-950 pt-20 pb-8 px-4 lg:px-6 flex items-center justify-center">
        <div className="max-w-md text-center">
          <Lock className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-white mb-2">Access Denied</h1>
          <p className="text-gray-400">You do not have admin privileges to access this panel.</p>
        </div>
      </div>
    );
  }

  const handleGrantAdmin = async (userId: string) => {
    if (!user?.id) return;
    setGrantingAdmin(true);
    const success = await grantAdminPrivilege(userId, user.id);
    if (success) {
      toast({ title: 'Success', description: 'Admin privilege granted' });
      fetchAllData();
    } else {
      toast({ title: 'Error', description: 'Failed to grant admin privilege', variant: 'destructive' });
    }
    setGrantingAdmin(false);
  };

  const handleRemoveAdmin = async (userId: string) => {
    if (!user?.id) return;
    const success = await removeAdminPrivilege(userId, user.id);
    if (success) {
      toast({ title: 'Success', description: 'Admin privilege removed' });
      fetchAllData();
    } else {
      toast({ title: 'Error', description: 'Failed to remove admin privilege', variant: 'destructive' });
    }
  };

  const handleApproveSubscription = async (requestId: string, planId: string) => {
    if (!user?.id) return;
    const success = await approveSubscription(requestId, user.id, 30);
    if (success) {
      toast({ title: 'Success', description: `${planId} subscription approved` });
      fetchAllData();
    } else {
      toast({ title: 'Error', description: 'Failed to approve subscription', variant: 'destructive' });
    }
  };

  const handleRejectSubscription = async (requestId: string) => {
    if (!user?.id) return;
    const success = await rejectSubscription(requestId, user.id, rejectReason || 'No reason provided');
    if (success) {
      toast({ title: 'Success', description: 'Subscription request rejected' });
      setRejectReason('');
      setSelectedSubscription(null);
      fetchAllData();
    } else {
      toast({ title: 'Error', description: 'Failed to reject subscription', variant: 'destructive' });
    }
  };

  const handleUpdateUser = async () => {
    if (!editingUser) return;
    const { error } = await supabase
      .from('users')
      .update({ role: editRole })
      .eq('id', editingUser.id);

    if (!error) {
      toast({ title: 'Success', description: 'User updated' });
      fetchAllData();
    } else {
      toast({ title: 'Error', description: 'Failed to update user', variant: 'destructive' });
    }
    setEditingUser(null);
  };

  const handleAdminSetSubscription = async (targetUserId: string) => {
    if (!user?.id) return;
    const chosenPlan = editingSubscriptions[targetUserId] || 'free';
    setUpdatingSubscriptionFor(targetUserId);
    const success = await setUserSubscriptionByAdmin(targetUserId, chosenPlan, user.id, 30);
    if (success) {
      toast({ title: 'Subscription Updated', description: `User subscription changed to ${chosenPlan}.` });
      fetchAllData();
    } else {
      toast({ title: 'Error', description: 'Failed to change subscription', variant: 'destructive' });
    }
    setUpdatingSubscriptionFor(null);
  };

  const handleAdminPasswordReset = async (targetUserId: string, targetName: string) => {
    if (!user?.id) return;
    const newPassword = window.prompt(`Set a new password for ${targetName}.\nMinimum 8 chars with upper/lowercase and number.`) || '';
    if (!newPassword.trim()) return;

    setResettingPasswordFor(targetUserId);
    try {
      const result = await adminResetUserPassword(targetUserId, newPassword.trim(), user.id);
      if (result.success) {
        toast({ title: 'Password Updated', description: `${targetName}'s password has been reset by admin.` });
      } else {
        toast({ title: 'Error', description: result.message, variant: 'destructive' });
      }
    } finally {
      setResettingPasswordFor(null);
    }
  };

  const handleAdminDeleteUser = async (targetUserId: string, targetName: string) => {
    if (!user?.id) return;
    if (targetUserId === user.id) {
      toast({ title: 'Blocked', description: 'You cannot delete your own admin account here.', variant: 'destructive' });
      return;
    }
    if (!window.confirm(`Delete user ${targetName}? This action permanently deletes account access.`)) return;

    setDeletingUserFor(targetUserId);
    const result = await adminDeleteUserAccount(targetUserId, user.id);
    if (result.success) {
      toast({ title: 'User Deleted', description: `${targetName} was removed.` });
      fetchAllData();
    } else {
      toast({ title: 'Error', description: result.message, variant: 'destructive' });
    }
    setDeletingUserFor(null);
  };

  const handleDeleteStore = async (storeId: string, storeName: string) => {
    if (!user?.id) return;
    if (!window.confirm(`Permanently delete "${storeName}" and its product catalog and store settings? Order history will be retained. This cannot be undone.`)) return;

    setDeletingStoreFor(storeId);
    const result = await deleteStoreByAdmin(storeId, user.id);
    if (result.success) {
      toast({ title: 'Store Deleted', description: `${storeName} was permanently removed.` });
      void fetchAllData();
    } else {
      toast({ title: 'Could not delete store', description: result.message, variant: 'destructive' });
    }
    setDeletingStoreFor(null);
  };

  const handleDeleteChannel = async (channelId: string, channelName: string) => {
    if (!user?.id) return;
    if (!window.confirm(`Permanently delete TV channel "${channelName}" and its associated videos, playlists, ads, and subscriptions? This cannot be undone.`)) return;

    setDeletingChannelFor(channelId);
    const result = await deleteTVChannelByAdmin(channelId, user.id);
    if (result.success) {
      toast({ title: 'Channel Deleted', description: `${channelName} was permanently removed.` });
      void fetchAllData();
    } else {
      toast({ title: 'Could not delete channel', description: result.message, variant: 'destructive' });
    }
    setDeletingChannelFor(null);
  };

  const handleDeleteRoom = async (room: AdminRoom) => {
    if (!user?.id) return;
    const roomName = room.title || room.room_code;
    if (!window.confirm(`Permanently delete room "${roomName}" (${room.room_code}), including its chat, bans, prayer requests, subscriptions, and class links? This cannot be undone.`)) return;

    setDeletingRoomFor(room.id);
    const result = await deleteInteractiveServiceRoomByAdmin(room.id, user.id);
    if (result.success) {
      toast({ title: 'Room Deleted', description: `${roomName} was permanently removed.` });
      void fetchAllData();
    } else {
      toast({ title: 'Could not delete room', description: result.message, variant: 'destructive' });
    }
    setDeletingRoomFor(null);
  };

  const handleChangeAdminPassword = async () => {
    if (!newPassword || !confirmPassword) {
      toast({ title: 'Error', description: 'Please fill in all password fields.', variant: 'destructive' });
      return;
    }
    if (newPassword !== confirmPassword) {
      toast({ title: 'Error', description: 'New passwords do not match.', variant: 'destructive' });
      return;
    }
    if (newPassword.length < 8) {
      toast({ title: 'Error', description: 'Password must be at least 8 characters.', variant: 'destructive' });
      return;
    }
    if (!/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
      toast({ title: 'Error', description: 'Password must contain uppercase, lowercase, and numbers.', variant: 'destructive' });
      return;
    }

    setChangingPassword(true);
    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      toast({ title: 'Password Changed', description: 'Your admin password has been updated successfully.' });
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to change password.', variant: 'destructive' });
    } finally {
      setChangingPassword(false);
    }
  };

  const handleLogoUpload = async (file: File) => {
    try {
      setUploadingLogo(true);
      const logoUrl = await uploadBrandingLogo(file);
      setBranding((current) => ({ ...current, logoUrl }));
      toast({ title: 'Logo uploaded', description: 'Save branding to publish the new logo.' });
    } catch (error) {
      toast({ title: 'Upload failed', description: error instanceof Error ? error.message : 'Could not upload logo.', variant: 'destructive' });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSaveBranding = async () => {
    try {
      setSavingBranding(true);
      await updateBrandingSettings(branding);
      toast({ title: 'Branding updated', description: 'The new Vindistream logo is now live.' });
    } catch (error) {
      toast({ title: 'Save failed', description: error instanceof Error ? error.message : 'Could not save branding.', variant: 'destructive' });
    } finally {
      setSavingBranding(false);
    }
  };

  const filteredUsers = users.filter(
    u => u.name.toLowerCase().includes(searchTerm.toLowerCase()) || u.email.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-8 px-4 lg:px-6">
      <div className="max-w-[1920px] mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-3xl font-bold text-white flex items-center gap-3">
              <Shield className="w-8 h-8 text-red-400" />
              Admin Control Panel
            </h1>
            <p className="text-sm text-gray-400 mt-1">Manage users, subscriptions, donations, stores, channels, rooms, and payments</p>
          </div>
          <button
            onClick={() => { fetchAllData(); toast({ title: 'Refreshed' }); }}
            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-gray-300 text-sm hover:text-white transition-colors"
          >
            <RefreshCw className="w-4 h-4" /> Refresh
          </button>
        </div>

        {activeTab === 'branding' && (
          <div className="max-w-2xl rounded-xl border border-gray-800 bg-gray-900 p-6">
            <div className="mb-6">
              <h2 className="text-xl font-semibold text-white">Brand identity</h2>
              <p className="mt-1 text-sm text-gray-400">Update the Vindistream logo shown across the platform.</p>
            </div>
            <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
              <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-lg border border-dashed border-gray-700 bg-gray-950 p-3">
                {branding.logoUrl ? <img src={branding.logoUrl} alt="Vindistream logo preview" className="max-h-full max-w-full object-contain" /> : <Settings className="h-10 w-10 text-gray-600" />}
              </div>
              <div className="flex-1 space-y-3">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-400">
                  <Upload className="h-4 w-4" />
                  {uploadingLogo ? 'Uploading...' : 'Choose logo'}
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={uploadingLogo} onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file) void handleLogoUpload(file);
                    event.target.value = '';
                  }} />
                </label>
                <p className="text-xs text-gray-500">PNG, JPEG, or WebP. Maximum 2 MB.</p>
                <input className={adminBillingInputClass} value={branding.logoUrl} placeholder="Or paste a public logo URL" onChange={(event) => setBranding((current) => ({ ...current, logoUrl: event.target.value }))} />
              </div>
            </div>
            <button onClick={() => void handleSaveBranding()} disabled={savingBranding || uploadingLogo} className="mt-6 inline-flex items-center gap-2 rounded-lg bg-cyan-600 px-4 py-2 text-sm font-semibold text-white hover:bg-cyan-500 disabled:cursor-not-allowed disabled:opacity-50">
              <Check className="h-4 w-4" />
              {savingBranding ? 'Saving...' : 'Save branding'}
            </button>
          </div>
        )}

        {activeTab === 'privacy-policy' && <PrivacyPolicyManagement />}
        {activeTab === 'ad-usage' && <AdminMarketingUsageLimits />}
        {activeTab === 'education' && <EducationSchoolManagement />}

        {/* Dashboard Tab */}
        {activeTab === 'dashboard' && (
          <div>
            <div className="mb-4">
              <h2 className="text-lg font-semibold text-white">Platform overview</h2>
              <p className="mt-1 text-sm text-gray-400">Key account and subscription metrics at a glance.</p>
            </div>
            <button
              type="button"
              onClick={() => setCurrentView('ai-seller-hunter')}
              className="mb-6 flex w-full items-center justify-between gap-4 rounded-xl border border-cyan-500/30 bg-gradient-to-r from-cyan-950/70 to-blue-950/50 p-5 text-left transition hover:border-cyan-400/60 hover:from-cyan-900/70 hover:to-blue-900/50"
            >
              <span className="flex items-center gap-4">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-500/15 text-cyan-300">
                  <Bot className="h-6 w-6" />
                </span>
                <span>
                  <span className="block font-semibold text-white">AI Seller Hunter</span>
                  <span className="mt-1 block text-sm text-gray-400">Discover and manage prospective VindiStream sellers</span>
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-cyan-300" />
            </button>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              {[
                { label: 'Total Users', value: users.length, icon: <Users className="w-5 h-5" /> },
                { label: 'Active Subscriptions', value: users.filter(u => u.subscription !== 'free').length, icon: <Crown className="w-5 h-5" /> },
                { label: 'Pending Approvals', value: pendingSubscriptions.length, icon: <AlertTriangle className="w-5 h-5" /> },
                { label: 'Total Revenue', value: `K${payments.filter(p => p.status === 'completed').reduce((sum, p) => sum + (p.amount || 0), 0)}`, icon: <TrendingUp className="w-5 h-5" /> },
              ].map((stat, i) => (
                <div key={i} className="bg-gradient-to-br from-gray-900 to-gray-800 border border-gray-800 rounded-xl p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="text-gray-400 text-sm font-medium">{stat.label}</p>
                      <p className="text-2xl font-bold text-white mt-2">{stat.value}</p>
                    </div>
                    <div className="text-red-400">{stat.icon}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Users Tab */}
        {activeTab === 'users' && (
          <div>
            <div className="flex gap-3 mb-6">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search users..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-red-500/50"
                />
              </div>
            </div>

            <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-800 bg-gray-800/50">
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Name</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Email</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Role</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Subscription</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Admin</th>
                    <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {filteredUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-gray-800/50 transition-colors">
                      <td className="px-6 py-4 text-sm text-white font-medium">{user.name}</td>
                      <td className="px-6 py-4 text-sm text-gray-400">{user.email}</td>
                      <td className="px-6 py-4 text-sm">
                        <span className={`px-2 py-1 rounded text-xs font-semibold ${
                          user.role === 'admin' ? 'bg-red-500/15 text-red-400' :
                          user.role === 'broadcaster' ? 'bg-cyan-500/15 text-cyan-400' :
                          'bg-gray-700/50 text-gray-400'
                        }`}>
                          {user.role}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm">
                        {(() => {
                          const normalized = normalizeSubscriptionPlan(user.subscription);
                          return (
                        <span className={`px-2 py-1 rounded text-xs font-semibold ${
                          normalized === 'enterprise' ? 'bg-amber-500/15 text-amber-400' :
                          normalized === 'pro' ? 'bg-cyan-500/15 text-cyan-400' :
                          'bg-gray-700/50 text-gray-400'
                        }`}>
                          {normalized}
                        </span>
                          );
                        })()}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        {user.is_admin ? (
                          <span className="text-red-400 font-semibold">Yes</span>
                        ) : (
                          <span className="text-gray-400">No</span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-sm">
                        <div className="flex items-center gap-2 flex-wrap">
                          <select
                            value={editingSubscriptions[user.id] || normalizeSubscriptionPlan(user.subscription)}
                            onChange={(e) =>
                              setEditingSubscriptions((prev) => ({
                                ...prev,
                                [user.id]: e.target.value as SubscriptionTier,
                              }))
                            }
                            className="px-2 py-1 rounded bg-gray-800 border border-gray-700 text-gray-200 text-xs"
                          >
                            <option value="free">Free</option>
                            <option value="pro">Pro</option>
                            <option value="enterprise">Enterprise</option>
                          </select>
                          <button
                            onClick={() => handleAdminSetSubscription(user.id)}
                            disabled={updatingSubscriptionFor === user.id}
                            className="px-2 py-1 rounded bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 text-xs font-medium transition-colors disabled:opacity-50"
                          >
                            {updatingSubscriptionFor === user.id ? 'Updating...' : 'Set Plan'}
                          </button>
                          {user.is_admin ? (
                            <button
                              onClick={() => handleRemoveAdmin(user.id)}
                              className="px-2 py-1 rounded bg-red-500/15 text-red-400 hover:bg-red-500/25 text-xs font-medium transition-colors"
                            >
                              Remove Admin
                            </button>
                          ) : (
                            <button
                              onClick={() => handleGrantAdmin(user.id)}
                              disabled={grantingAdmin}
                              className="px-2 py-1 rounded bg-gray-700 text-gray-300 hover:bg-gray-600 text-xs font-medium transition-colors disabled:opacity-50"
                            >
                              Grant Admin
                            </button>
                          )}
                          <button
                            onClick={() => handleAdminPasswordReset(user.id, user.name)}
                            disabled={resettingPasswordFor === user.id}
                            className="px-2 py-1 rounded bg-blue-500/15 text-blue-300 hover:bg-blue-500/25 text-xs font-medium transition-colors disabled:opacity-50"
                          >
                            {resettingPasswordFor === user.id ? 'Resetting...' : 'Reset Password'}
                          </button>
                          <button
                            onClick={() => handleAdminDeleteUser(user.id, user.name)}
                            disabled={deletingUserFor === user.id}
                            className="px-2 py-1 rounded bg-red-500/20 text-red-300 hover:bg-red-500/30 text-xs font-medium transition-colors disabled:opacity-50"
                          >
                            {deletingUserFor === user.id ? 'Deleting...' : 'Delete User'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Subscriptions Tab */}
        {activeTab === 'subscriptions' && (
          <div>
            <div className="space-y-4">
              {pendingSubscriptions.length === 0 ? (
                <div className="text-center py-12">
                  <CheckCircle className="w-12 h-12 text-gray-600 mx-auto mb-4" />
                  <p className="text-gray-400">No pending subscription requests</p>
                </div>
              ) : (
                pendingSubscriptions.map((req) => (
                  <div key={req.id} className="bg-gray-900 border border-gray-800 rounded-xl p-6">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
                      <div>
                        <h3 className="text-lg font-bold text-white">{req.users?.name || 'Unknown User'}</h3>
                        <p className="text-sm text-gray-400">{req.users?.email}</p>
                        <p className="text-sm text-gray-500 mt-1">Requesting: {req.requested_plan}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-bold text-amber-400">{MARKETING_STUDIO_PLANS[req.requested_plan as keyof typeof MARKETING_STUDIO_PLANS] ? `$${MARKETING_STUDIO_PLANS[req.requested_plan as keyof typeof MARKETING_STUDIO_PLANS].priceUsd}` : `${SUBSCRIPTION_PLANS[req.requested_plan]?.price || 0}K`}</p>
                        <p className="text-xs text-gray-400">Monthly</p>
                      </div>
                    </div>

                    {req.payment_method && (<p className="text-sm text-gray-400 mb-2">Payment Method: {req.payment_method}</p>)}
                    {req.payment_proof && (
                      <p className="text-sm text-gray-300 mb-4">Payment transaction ID / voucher: <span className="font-mono text-amber-300">{req.payment_proof}</span></p>
                    )}

                    <div className="flex gap-3">
                      <button
                        onClick={() => handleApproveSubscription(req.id, req.requested_plan)}
                        className="flex-1 px-4 py-2 rounded-lg bg-green-500/15 text-green-400 font-medium hover:bg-green-500/25 transition-colors"
                      >
                        <Check className="w-4 h-4 inline mr-2" />
                        Approve
                      </button>
                      <button
                        onClick={() => setSelectedSubscription(req)}
                        className="flex-1 px-4 py-2 rounded-lg bg-red-500/15 text-red-400 font-medium hover:bg-red-500/25 transition-colors"
                      >
                        <X className="w-4 h-4 inline mr-2" />
                        Reject
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Stores Tab */}
        {activeTab === 'stores' && (
          <div>
            <StoreManagement
              stores={stores}
              isAdmin={isAdmin}
              canDelete={isSuperAdmin}
              onDeleteStore={handleDeleteStore}
              deletingStoreFor={deletingStoreFor}
            />
          </div>
        )}

        {/* TV Channels Tab */}
        {activeTab === 'channels' && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-800 bg-gray-800/50">
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Channel Name</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Owner</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Sport Type</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Status</th>
                  {isSuperAdmin && <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {channels.map((channel) => (
                  <tr key={channel.id} className="hover:bg-gray-800/50 transition-colors">
                    <td className="px-6 py-4 text-sm text-white font-medium">{channel.name}</td>
                    <td className="px-6 py-4 text-sm text-gray-400">{channel.users?.name || 'Unknown'}</td>
                    <td className="px-6 py-4 text-sm text-gray-400">{channel.sport_type}</td>
                    <td className="px-6 py-4 text-sm">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${
                        channel.is_active ? 'bg-green-500/15 text-green-400' : 'bg-gray-700/50 text-gray-400'
                      }`}>
                        {channel.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    {isSuperAdmin && (
                      <td className="px-6 py-4 text-sm">
                        <button
                          onClick={() => handleDeleteChannel(channel.id, channel.name)}
                          disabled={deletingChannelFor === channel.id}
                          className="px-2 py-1 rounded bg-red-500/15 text-red-300 hover:bg-red-500/25 text-xs font-medium transition-colors disabled:opacity-50"
                        >
                          {deletingChannelFor === channel.id ? 'Deleting...' : 'Delete Channel'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'rooms' && (
          <div className="overflow-hidden rounded-xl border border-gray-800 bg-gray-900">
            <div className="border-b border-gray-800 px-5 py-4">
              <h2 className="text-lg font-semibold text-white">Service Rooms</h2>
              <p className="mt-1 text-sm text-gray-400">Manage and permanently remove live and permanent rooms.</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px]">
                <thead>
                  <tr className="border-b border-gray-800 bg-gray-800/50">
                    <th className="px-5 py-3 text-left text-sm font-semibold text-gray-300">Room</th>
                    <th className="px-5 py-3 text-left text-sm font-semibold text-gray-300">Host</th>
                    <th className="px-5 py-3 text-left text-sm font-semibold text-gray-300">Type</th>
                    <th className="px-5 py-3 text-left text-sm font-semibold text-gray-300">Status</th>
                    <th className="px-5 py-3 text-left text-sm font-semibold text-gray-300">Participants</th>
                    <th className="px-5 py-3 text-left text-sm font-semibold text-gray-300">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-800">
                  {rooms.map((room) => (
                    <tr key={room.id} className="hover:bg-gray-800/50">
                      <td className="px-5 py-4">
                        <p className="font-medium text-white">{room.title || 'Untitled room'}</p>
                        <p className="mt-1 font-mono text-xs text-gray-500">{room.room_code}</p>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-400">{room.host_name || room.host_email || 'Unknown'}</td>
                      <td className="px-5 py-4 text-sm text-gray-300">{room.is_permanent ? 'Permanent' : 'Live'}</td>
                      <td className="px-5 py-4 text-sm">
                        <span className={room.is_active ? 'text-emerald-400' : 'text-gray-500'}>
                          {room.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-300">{room.participant_count ?? 0}</td>
                      <td className="px-5 py-4">
                        {isSuperAdmin && (
                          <button
                            onClick={() => void handleDeleteRoom(room)}
                            disabled={deletingRoomFor === room.id}
                            className="inline-flex items-center gap-1.5 rounded bg-red-500/15 px-2.5 py-1.5 text-xs font-medium text-red-300 transition-colors hover:bg-red-500/25 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            {deletingRoomFor === room.id ? 'Deleting...' : 'Delete Room'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {rooms.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-5 py-12 text-center text-sm text-gray-400">No rooms found.</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Orders Tab */}
        {activeTab === 'orders' && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-800 bg-gray-800/50">
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Order ID</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Customer</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Amount</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Status</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-gray-800/50 transition-colors">
                    <td className="px-6 py-4 text-sm text-white font-mono">{order.id.slice(0, 8)}</td>
                    <td className="px-6 py-4 text-sm text-gray-400">{order.users?.name || 'Unknown'}</td>
                    <td className="px-6 py-4 text-sm text-white font-semibold">K{order.total_amount}</td>
                    <td className="px-6 py-4 text-sm">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${
                        order.status === 'completed' ? 'bg-green-500/15 text-green-400' :
                        order.status === 'pending' ? 'bg-yellow-500/15 text-yellow-400' :
                        'bg-gray-700/50 text-gray-400'
                      }`}>
                        {order.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-400">{new Date(order.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Payments Tab */}
        {activeTab === 'payments' && (
          <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="border-b border-gray-800 bg-gray-800/50">
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Payment ID</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">User</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Amount</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Method</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Status</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-gray-300">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-800">
                {payments.map((payment) => (
                  <tr key={payment.id} className="hover:bg-gray-800/50 transition-colors">
                    <td className="px-6 py-4 text-sm text-white font-mono">{payment.id.slice(0, 8)}</td>
                    <td className="px-6 py-4 text-sm text-gray-400">{payment.users?.name || 'Unknown'}</td>
                    <td className="px-6 py-4 text-sm text-white font-semibold">K{payment.amount}</td>
                    <td className="px-6 py-4 text-sm text-gray-400">{payment.payment_method}</td>
                    <td className="px-6 py-4 text-sm">
                      <span className={`px-2 py-1 rounded text-xs font-semibold ${
                        payment.status === 'completed' ? 'bg-green-500/15 text-green-400' :
                        payment.status === 'pending' ? 'bg-yellow-500/15 text-yellow-400' :
                        'bg-red-500/15 text-red-400'
                      }`}>
                        {payment.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-400">{new Date(payment.created_at).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Billing Tab */}
        {activeTab === 'billing' && <AdminBillingWorkspace />}

        {/* Security Tab */}
        {activeTab === 'security' && (
          <div className="max-w-2xl">
            <div className="bg-gray-900 border border-gray-800 rounded-xl p-6 space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white flex items-center gap-2 mb-2">
                  <Lock className="w-5 h-5 text-cyan-400" />
                  Change Admin Password
                </h2>
                <p className="text-sm text-gray-400">Update your admin account password. Minimum 8 characters with uppercase, lowercase, and numbers.</p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">New Password</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    className="w-full px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-2">Confirm Password</label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white placeholder-gray-500 focus:outline-none focus:border-cyan-500/50 transition-colors"
                  />
                </div>

                <div className="bg-gray-800/50 border border-gray-700 rounded-lg p-4">
                  <h3 className="text-sm font-semibold text-gray-300 mb-3">Password Requirements</h3>
                  <ul className="space-y-2 text-sm">
                    <li className={`flex items-center gap-2 ${
                      newPassword.length >= 8 ? 'text-green-400' : 'text-gray-500'
                    }`}>
                      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-xs ${
                        newPassword.length >= 8 ? 'bg-green-500/20 text-green-400' : 'bg-gray-700'
                      }`}>
                        {newPassword.length >= 8 && '✓'}
                      </span>
                      At least 8 characters
                    </li>
                    <li className={`flex items-center gap-2 ${
                      /[A-Z]/.test(newPassword) ? 'text-green-400' : 'text-gray-500'
                    }`}>
                      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-xs ${
                        /[A-Z]/.test(newPassword) ? 'bg-green-500/20 text-green-400' : 'bg-gray-700'
                      }`}>
                        {/[A-Z]/.test(newPassword) && '✓'}
                      </span>
                      At least one uppercase letter
                    </li>
                    <li className={`flex items-center gap-2 ${
                      /[a-z]/.test(newPassword) ? 'text-green-400' : 'text-gray-500'
                    }`}>
                      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-xs ${
                        /[a-z]/.test(newPassword) ? 'bg-green-500/20 text-green-400' : 'bg-gray-700'
                      }`}>
                        {/[a-z]/.test(newPassword) && '✓'}
                      </span>
                      At least one lowercase letter
                    </li>
                    <li className={`flex items-center gap-2 ${
                      /[0-9]/.test(newPassword) ? 'text-green-400' : 'text-gray-500'
                    }`}>
                      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-xs ${
                        /[0-9]/.test(newPassword) ? 'bg-green-500/20 text-green-400' : 'bg-gray-700'
                      }`}>
                        {/[0-9]/.test(newPassword) && '✓'}
                      </span>
                      At least one number
                    </li>
                    <li className={`flex items-center gap-2 ${
                      newPassword === confirmPassword && newPassword.length > 0 ? 'text-green-400' : 'text-gray-500'
                    }`}>
                      <span className={`w-4 h-4 rounded-full flex items-center justify-center text-xs ${
                        newPassword === confirmPassword && newPassword.length > 0 ? 'bg-green-500/20 text-green-400' : 'bg-gray-700'
                      }`}>
                        {newPassword === confirmPassword && newPassword.length > 0 && '✓'}
                      </span>
                      Passwords match
                    </li>
                  </ul>
                </div>

                <button
                  onClick={handleChangeAdminPassword}
                  disabled={changingPassword}
                  className="w-full px-4 py-3 rounded-lg bg-cyan-600 text-white font-semibold hover:bg-cyan-500 disabled:opacity-60 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
                >
                  {changingPassword ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      Updating Password...
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      Update Password
                    </>
                  )}
                </button>
              </div>

              <div className="pt-4 border-t border-gray-800">
                <p className="text-xs text-gray-500">🔒 For security, you will need to sign in again with your new password on your next visit.</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Reject Subscription Modal */}
      {selectedSubscription && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <h3 className="text-xl font-bold text-white mb-4">Reject Subscription</h3>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Reason for rejection..."
              className="w-full px-4 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-red-500/50 min-h-[120px] mb-4"
            />
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setSelectedSubscription(null);
                  setRejectReason('');
                }}
                className="flex-1 px-4 py-2 rounded-lg bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => handleRejectSubscription(selectedSubscription.id)}
                className="flex-1 px-4 py-2 rounded-lg bg-red-500/15 text-red-400 font-medium hover:bg-red-500/25 transition-colors"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPanelEnhanced;
