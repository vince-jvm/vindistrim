import React, { useState, useEffect } from 'react';
import {
  TrendingUp, Calendar, DollarSign, FileText, AlertTriangle, CheckCircle,
  Clock, AlertCircle, Loader, ChevronDown
} from 'lucide-react';
import { reportingService, type CurrencyPaymentSummary, type MonthlyReport, type YearlyReport } from '@/services/reportingService';

export const BillingReportingDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'monthly' | 'yearly'>('monthly');
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
  const [monthlyReport, setMonthlyReport] = useState<MonthlyReport | null>(null);
  const [yearlyReport, setYearlyReport] = useState<YearlyReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 5 }, (_, i) => currentYear - i);
  const months = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  // Load reports
  useEffect(() => {
    const loadReports = async () => {
      try {
        setLoading(true);
        setError('');

        if (activeTab === 'monthly') {
          setMonthlyReport(null);
          const report = await reportingService.getMonthlyReport(selectedYear, selectedMonth);
          setMonthlyReport(report);
        } else {
          setYearlyReport(null);
          const report = await reportingService.getYearlyReport(selectedYear);
          setYearlyReport(report);
        }
      } catch (err) {
        setError(`Failed to load report: ${err instanceof Error ? err.message : 'Unknown error'}`);
      } finally {
        setLoading(false);
      }
    };

    loadReports();
  }, [activeTab, selectedYear, selectedMonth]);

  const formatCurrency = (amount: number, currencyCode = 'USD') => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: currencyCode,
    }).format(amount);
  };

  const formatCurrencyBreakdown = (totals: CurrencyPaymentSummary[]) => totals.length
    ? totals.map(({ currency, total }) => `${currency} ${total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`).join(' / ')
    : formatCurrency(0);
  const unavailableValue = loading ? 'Loading...' : 'Unavailable';

  const StatCard: React.FC<{
    title: string;
    value: string | number;
    icon: React.ReactNode;
    color: string;
  }> = ({ title, value, icon, color }) => (
    <div className={`min-w-0 rounded-lg border ${color} p-4`}>
      <div className="flex min-w-0 items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-gray-600">{title}</p>
          <p className="mt-2 text-xl font-bold leading-tight text-gray-900 [overflow-wrap:anywhere]">{value}</p>
        </div>
        <div className={`shrink-0 rounded-full p-3 opacity-20 ${color.split('border-')[1].split(' ')[0]}`}>
          {icon}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-gray-900">Financial Reports</h2>
        <p className="text-gray-600">Track your invoices, payments, and revenue</p>
      </div>

      {/* Tab Selection */}
      <div className="flex gap-2">
        <button
          onClick={() => setActiveTab('monthly')}
          className={`px-4 py-2 rounded-lg font-medium transition ${
            activeTab === 'monthly'
              ? 'bg-purple-600 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          Monthly
        </button>
        <button
          onClick={() => setActiveTab('yearly')}
          className={`px-4 py-2 rounded-lg font-medium transition ${
            activeTab === 'yearly'
              ? 'bg-purple-600 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          Yearly
        </button>
      </div>

      {/* Date Selection */}
      <div className="flex gap-4">
        <div>
          <label className="block text-xs font-medium text-gray-600 mb-1">Year</label>
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
            className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
          >
            {years.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </div>

        {activeTab === 'monthly' && (
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Month</label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(Number(e.target.value))}
              className="px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-purple-500"
            >
              {months.map((month, index) => (
                <option key={month} value={index + 1}>
                  {month}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Error Message */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 flex gap-2">
          <AlertCircle className="h-5 w-5 flex-shrink-0" />
          {error}
        </div>
      )}
      {loading && <div className="flex items-center gap-2 text-sm text-gray-500" role="status"><Loader className="h-4 w-4 animate-spin" />Loading report data...</div>}

      {activeTab === 'monthly' && !monthlyReport && (
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" aria-live="polite">
          <StatCard title="Total Revenue" value={unavailableValue} icon={<DollarSign className="h-6 w-6" />} color="border-green-200 bg-green-50" />
          <StatCard title="Invoices Issued" value={unavailableValue} icon={<FileText className="h-6 w-6" />} color="border-blue-200 bg-blue-50" />
          <StatCard title="Total Invoice Amount" value={unavailableValue} icon={<TrendingUp className="h-6 w-6" />} color="border-purple-200 bg-purple-50" />
          <StatCard title="Paid Invoices Total" value={unavailableValue} icon={<CheckCircle className="h-6 w-6" />} color="border-emerald-200 bg-emerald-50" />
          <StatCard title="Quotations" value={unavailableValue} icon={<FileText className="h-6 w-6" />} color="border-amber-200 bg-amber-50" />
        </div>
      )}

      {activeTab === 'yearly' && !yearlyReport && (
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5" aria-live="polite">
          <StatCard title="Total Revenue" value={unavailableValue} icon={<DollarSign className="h-6 w-6" />} color="border-green-200 bg-green-50" />
          <StatCard title="Invoices Issued" value={unavailableValue} icon={<FileText className="h-6 w-6" />} color="border-blue-200 bg-blue-50" />
          <StatCard title="Total Invoice Amount" value={unavailableValue} icon={<TrendingUp className="h-6 w-6" />} color="border-purple-200 bg-purple-50" />
          <StatCard title="Paid Invoices Total" value={unavailableValue} icon={<CheckCircle className="h-6 w-6" />} color="border-emerald-200 bg-emerald-50" />
          <StatCard title="Quotations" value={unavailableValue} icon={<FileText className="h-6 w-6" />} color="border-amber-200 bg-amber-50" />
        </div>
      )}

      {/* Monthly Report */}
      {activeTab === 'monthly' && monthlyReport && (
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">
              {monthlyReport.monthName} {monthlyReport.year}
            </h3>
          </div>

          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard
              title="Total Revenue"
              value={formatCurrencyBreakdown(monthlyReport.paymentsByCurrency)}
              icon={<DollarSign className="h-6 w-6" />}
              color="border-green-200 bg-green-50"
            />
            <StatCard
              title="Invoices Issued"
              value={monthlyReport.invoices.count}
              icon={<FileText className="h-6 w-6" />}
              color="border-blue-200 bg-blue-50"
            />
            <StatCard
              title="Total Invoice Amount"
              value={formatCurrencyBreakdown(monthlyReport.invoicesByCurrency)}
              icon={<TrendingUp className="h-6 w-6" />}
              color="border-purple-200 bg-purple-50"
            />
            <StatCard
              title="Paid Invoices Total"
              value={formatCurrencyBreakdown(monthlyReport.paidInvoicesByCurrency)}
              icon={<CheckCircle className="h-6 w-6" />}
              color="border-emerald-200 bg-emerald-50"
            />
            <StatCard
              title="Quotations"
              value={monthlyReport.quotations.count}
              icon={<FileText className="h-6 w-6" />}
              color="border-amber-200 bg-amber-50"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {(monthlyReport.currencies.length ? monthlyReport.currencies : [{ currency: 'USD', total: 0, count: 0, paid: 0, paidAmount: 0, unpaid: 0, unpaidAmount: 0, pending: 0, pendingAmount: 0, overdue: 0, overdueAmount: 0, partiallyPaid: 0, partiallyPaidAmount: 0 }]).map((summary) => (
              <div key={summary.currency} className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-lg font-bold text-gray-900">{summary.currency}</h4>
                  <span className="text-xs uppercase tracking-wide text-gray-500">{summary.count} docs</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded border border-green-200 bg-green-50 p-2">
                    <p className="text-xs text-gray-600">Paid</p>
                    <p className="font-semibold text-green-900">{formatCurrency(summary.paidAmount, summary.currency)}</p>
                  </div>
                  <div className="rounded border border-red-200 bg-red-50 p-2">
                    <p className="text-xs text-gray-600">Unpaid</p>
                    <p className="font-semibold text-red-900">{formatCurrency(summary.unpaidAmount, summary.currency)}</p>
                  </div>
                  <div className="rounded border border-yellow-200 bg-yellow-50 p-2">
                    <p className="text-xs text-gray-600">Pending</p>
                    <p className="font-semibold text-yellow-900">{formatCurrency(summary.pendingAmount, summary.currency)}</p>
                  </div>
                  <div className="rounded border border-orange-200 bg-orange-50 p-2">
                    <p className="text-xs text-gray-600">Overdue</p>
                    <p className="font-semibold text-orange-900">{formatCurrency(summary.overdueAmount, summary.currency)}</p>
                  </div>
                  <div className="rounded border border-purple-200 bg-purple-50 p-2 col-span-2">
                    <p className="text-xs text-gray-600">Total</p>
                    <p className="font-semibold text-purple-900">{formatCurrency(summary.total, summary.currency)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Yearly Report */}
      {activeTab === 'yearly' && yearlyReport && (
        <div className="space-y-6">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Year {yearlyReport.year}</h3>
          </div>

          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <StatCard
              title="Total Revenue"
              value={formatCurrencyBreakdown(yearlyReport.paymentsByCurrency)}
              icon={<DollarSign className="h-6 w-6" />}
              color="border-green-200 bg-green-50"
            />
            <StatCard
              title="Invoices Issued"
              value={yearlyReport.invoices.count}
              icon={<FileText className="h-6 w-6" />}
              color="border-blue-200 bg-blue-50"
            />
            <StatCard
              title="Total Invoice Amount"
              value={formatCurrencyBreakdown(yearlyReport.invoicesByCurrency)}
              icon={<TrendingUp className="h-6 w-6" />}
              color="border-purple-200 bg-purple-50"
            />
            <StatCard
              title="Paid Invoices Total"
              value={formatCurrencyBreakdown(yearlyReport.paidInvoicesByCurrency)}
              icon={<CheckCircle className="h-6 w-6" />}
              color="border-emerald-200 bg-emerald-50"
            />
            <StatCard
              title="Quotations"
              value={yearlyReport.quotations.count}
              icon={<FileText className="h-6 w-6" />}
              color="border-amber-200 bg-amber-50"
            />
          </div>

          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {(yearlyReport.currencies.length ? yearlyReport.currencies : [{ currency: 'USD', total: 0, count: 0, paid: 0, paidAmount: 0, unpaid: 0, unpaidAmount: 0, pending: 0, pendingAmount: 0, overdue: 0, overdueAmount: 0, partiallyPaid: 0, partiallyPaidAmount: 0 }]).map((summary) => (
              <div key={summary.currency} className="rounded-lg border border-gray-200 bg-gray-50 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-lg font-bold text-gray-900">{summary.currency}</h4>
                  <span className="text-xs uppercase tracking-wide text-gray-500">{summary.count} docs</span>
                </div>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded border border-green-200 bg-green-50 p-2">
                    <p className="text-xs text-gray-600">Paid</p>
                    <p className="font-semibold text-green-900">{formatCurrency(summary.paidAmount, summary.currency)}</p>
                  </div>
                  <div className="rounded border border-red-200 bg-red-50 p-2">
                    <p className="text-xs text-gray-600">Unpaid</p>
                    <p className="font-semibold text-red-900">{formatCurrency(summary.unpaidAmount, summary.currency)}</p>
                  </div>
                  <div className="rounded border border-yellow-200 bg-yellow-50 p-2">
                    <p className="text-xs text-gray-600">Pending</p>
                    <p className="font-semibold text-yellow-900">{formatCurrency(summary.pendingAmount, summary.currency)}</p>
                  </div>
                  <div className="rounded border border-orange-200 bg-orange-50 p-2">
                    <p className="text-xs text-gray-600">Overdue</p>
                    <p className="font-semibold text-orange-900">{formatCurrency(summary.overdueAmount, summary.currency)}</p>
                  </div>
                  <div className="rounded border border-purple-200 bg-purple-50 p-2 col-span-2">
                    <p className="text-xs text-gray-600">Total</p>
                    <p className="font-semibold text-purple-900">{formatCurrency(summary.total, summary.currency)}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div>
            <h4 className="text-md font-semibold text-gray-900 mb-4">Monthly Breakdown</h4>
            <div className="overflow-x-auto border border-gray-200 rounded-lg">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50">
                    <th className="px-4 py-3 text-left font-semibold text-gray-900">Month</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-900">Invoices</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-900">Amount</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-900">Paid invoices</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-900">Unpaid</th>
                    <th className="px-4 py-3 text-left font-semibold text-gray-900">Revenue</th>
                  </tr>
                </thead>
                <tbody>
                  {yearlyReport.months.map((month) => (
                    <tr key={month.month} className="border-b border-gray-200 hover:bg-gray-50">
                      <td className="px-4 py-3 font-medium text-gray-900">{month.monthName}</td>
                      <td className="px-4 py-3 text-gray-600">{month.invoices.count}</td>
                      <td className="px-4 py-3 text-gray-900">{formatCurrencyBreakdown(month.invoicesByCurrency)}</td>
                      <td className="px-4 py-3 text-green-900">
                        <div>{formatCurrencyBreakdown(month.paidInvoicesByCurrency)}</div>
                        <div className="text-xs text-gray-500">{month.invoices.paid} invoices</div>
                      </td>
                      <td className="px-4 py-3 text-red-900">{month.invoices.unpaid}</td>
                      <td className="px-4 py-3 font-medium text-purple-900">{formatCurrencyBreakdown(month.paymentsByCurrency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default BillingReportingDashboard;
