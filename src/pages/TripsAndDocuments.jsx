import { useState, useEffect } from 'react';
import { ClipboardList, Plus, Search, Edit2, Trash2, FileText, Download, Eye, Filter, ChevronDown, LayoutDashboard, Calendar, Truck, Settings, LogOut, Menu, X, Bell, IndianRupee } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AiOutlineFullscreen, AiOutlineFullscreenExit } from 'react-icons/ai';
import { Topbar } from '../components/Topbar';
import { usePermissions } from '../hooks/usePermissions';
import { billing } from '../services/api';
import { formatCurrency, formatDate } from '../constants/trip';

// The three documents the backend can render for a trip. `kind` matches the
// :kind segment of /api/billing-trips/:id/documents/:kind.
const DOCUMENT_TYPES = [
  { kind: 'invoice', label: 'Tax Invoice', color: 'text-blue-600' },
  { kind: 'lr', label: 'Lorry Receipt (LR)', color: 'text-amber-600' },
  { kind: 'goods', label: 'Goods Declaration', color: 'text-green-600' },
];

// "Mumbai, Maharashtra, India" → "Mumbai"
const shortPlace = (name) => (name || '').split(',')[0].trim() || '—';

// "Mumbai → Surat", or '' for an LR saved with neither place.
const routeLabel = ({ fromLocation, toLocation }) =>
  fromLocation || toLocation ? `${shortPlace(fromLocation)} → ${shortPlace(toLocation)}` : '';

export function TripsAndDocuments() {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  // This page is the billing side of a trip — the LR/invoice paperwork —
  // so it is gated on `billing`, not on the planned-trip resource.
  const { can } = usePermissions();
  const [activeTab, setActiveTab] = useState('trips');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState('all');
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedTrip, setSelectedTrip] = useState(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [loadError, setLoadError] = useState('');
  // What happened to the trip behind the LR just saved or deleted:
  // { trip, warnings }. Handed over by the Add/Edit Trip page.
  const location = useLocation();
  const [tripNotice, setTripNotice] = useState(location.state?.tripNotice || null);
  const [downloading, setDownloading] = useState('');

  const [paymentForm, setPaymentForm] = useState({ amount: '', mode: 'Cash', date: '' });
  const [paymentError, setPaymentError] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => {
        setIsFullscreen(true);
      }).catch(err => {
        console.log('Fullscreen request failed:', err);
      });
    } else {
      document.exitFullscreen().then(() => {
        setIsFullscreen(false);
      });
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const menuItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'trips', label: 'Trips & Documents', icon: FileText },
    { id: 'ledger', label: 'Daily Ledger', icon: Calendar },
    { id: 'fleet', label: 'Fleet & Drivers', icon: Truck },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const handleMenuClick = (itemId) => {
    if (itemId === 'dashboard') {
      navigate('/dashboard/dashboard');
    } else if (itemId === 'trips') {
      navigate('/trips-and-documents');
    } else if (itemId === 'ledger') {
      navigate('/daily-ledger');
    } else if (itemId === 'fleet') {
      navigate('/fleet-and-drivers');
    } else if (itemId === 'settings') {
      navigate('/settings');
    }
  };

  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await billing.list();
        if (!cancelled) setTrips(res.billingTrips);
      } catch (err) {
        if (!cancelled) setLoadError(err.message || 'Failed to load trips');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Shown once: dropped from the history entry so a refresh does not repeat it.
  useEffect(() => {
    if (location.state?.tripNotice) navigate(location.pathname, { replace: true, state: null });
  }, [location, navigate]);

  const filteredTrips = trips.filter((trip) => {
    const matchesSearch =
      trip.truck.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (trip.lr || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      (trip.bill || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
      trip.partyName.toLowerCase().includes(searchQuery.toLowerCase());

    if (filterType === 'all') return matchesSearch;
    return matchesSearch && trip.status.toLowerCase() === filterType;
  });

  const getStatusColor = (status) => {
    switch (status) {
      case 'Paid':
        return 'bg-green-100 text-green-800';
      case 'Partial':
        return 'bg-yellow-100 text-yellow-800';
      case 'Pending':
        return 'bg-red-100 text-red-800';
      default:
        return 'bg-slate-100 text-slate-800';
    }
  };

  // Keyed as "tripId:kind" so only the clicked button shows a spinner.
  const handleDownload = async (tripId, kind) => {
    setDownloading(`${tripId}:${kind}`);
    setLoadError('');
    try {
      await billing.downloadDocument(tripId, kind);
    } catch (err) {
      setLoadError(err.message || 'Failed to download document');
    } finally {
      setDownloading('');
    }
  };

  const handleDeleteTrip = async (trip) => {
    const id = trip._id || trip.id;
    const name = trip.lr ? `LR ${trip.lr}` : 'this LR';
    const question = [
      `Delete ${name} for ${trip.partyName} (${formatCurrency(trip.amount)})?`,
      trip.tripOrder ? 'Its trip will also be cancelled if it has not left yet.' : '',
      'This cannot be undone.',
    ].filter(Boolean).join('\n\n');
    if (!window.confirm(question)) return;

    setLoadError('');
    try {
      const res = await billing.remove(id);
      setTripNotice({ trip: null, warnings: res.warnings || [] });
      setTrips((prev) => prev.filter((trip) => (trip._id || trip.id) !== id));
    } catch (err) {
      setLoadError(err.message || 'Failed to delete trip');
    }
  };

  // Puts an LR the server just returned into the list and the open modal, and
  // refills the amount with what is still due.
  const showPaymentsOf = (trip) => {
    setSelectedTrip(trip);
    setTrips((prev) => prev.map((t) => (t._id === trip._id ? trip : t)));
    setPaymentForm((prev) => ({ ...prev, amount: String(trip.paymentSummary.balance) }));
  };

  const openPaymentModal = (trip) => {
    setPaymentError('');
    setPaymentForm({ amount: '', mode: 'Cash', date: new Date().toISOString().slice(0, 10) });
    showPaymentsOf(trip);
    setShowPaymentModal(true);
  };

  const handleRecordPayment = async (confirmDuplicate = false) => {
    if (!selectedTrip) return;
    setSavingPayment(true);
    setPaymentError('');
    try {
      const res = await billing.addPayment(selectedTrip._id, {
        ...paymentForm,
        amount: Number(paymentForm.amount),
        confirmDuplicate,
      });
      showPaymentsOf(res.billingTrip);
      setShowPaymentModal(false);
    } catch (err) {
      if (err.data?.duplicate && window.confirm(`${err.message}\n\nRecord it again?`)) {
        return handleRecordPayment(true);
      }
      setPaymentError(err.message || 'Failed to record payment');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleRemovePayment = async (payment) => {
    if (!window.confirm(`Remove the payment of ${formatCurrency(payment.amount)}?`)) return;
    setSavingPayment(true);
    setPaymentError('');
    try {
      const res = await billing.removePayment(selectedTrip._id, payment._id);
      showPaymentsOf(res.billingTrip);
    } catch (err) {
      setPaymentError(err.message || 'Failed to remove payment');
    } finally {
      setSavingPayment(false);
    }
  };

  // Recording a payment used to overwrite the freight with the amount received.
  // The form always sets freight to quantity × rate, so an LR marked paid that
  // way and now below it was probably hit. Returns what the freight should be.
  const overwrittenFreight = (trip) => {
    const expected = (trip.goods?.quantity || 0) * (trip.goods?.freightRate || 0);
    const markedPaid = trip.status !== 'Pending' && !trip.payments?.length;
    return markedPaid && trip.amount < expected - 0.5 ? expected : null;
  };

  // Editing happens on the full Add/Edit Trip page (/add-new-trip/:id) rather
  // than in a modal here, so every field of the trip is reachable — the modal
  // could only reach truck, LR, bill, party, amount, date and status.

  return (
    <div className="flex flex-col h-screen bg-slate-50">
      <Topbar />

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto">
        <div className="p-6 w-full space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Trips & Documents</h1>
          <p className="text-slate-600 mt-1">Manage your trips, expenses, and payment records</p>
        </div>
        {can('billing', 'create') && (
          <button
            onClick={() => navigate('/add-new-trip')}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add New Trip
          </button>
        )}
      </div>

      {/* Search and Filter Bar */}
      <div className="bg-white rounded-lg border border-slate-200 p-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:gap-4">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-3 w-5 h-5 text-slate-400" />
            <input
              type="text"
              placeholder="Search by truck, LR, bill, or party name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-5 h-5 text-slate-600" />
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              className="px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">All Status</option>
              <option value="paid">Paid</option>
              <option value="partial">Partial</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-4 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('trips')}
          className={`px-4 py-3 font-medium transition-colors ${
            activeTab === 'trips'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          All Trips
        </button>
        <button
          onClick={() => setActiveTab('documents')}
          className={`px-4 py-3 font-medium transition-colors ${
            activeTab === 'documents'
              ? 'text-blue-600 border-b-2 border-blue-600'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Documents
        </button>
      </div>

      {tripNotice?.trip && (
        <div className="bg-green-50 border border-green-200 text-green-800 text-sm rounded-lg px-4 py-3">
          LR saved. Trip{' '}
          {can('trips', 'read') ? (
            <Link to={`/trips/${tripNotice.trip._id}`} className="font-medium underline">
              {tripNotice.trip.tripNumber}
            </Link>
          ) : (
            <span className="font-medium">{tripNotice.trip.tripNumber}</span>
          )}{' '}
          was created automatically.
        </div>
      )}

      {tripNotice?.warnings.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-lg px-4 py-3 space-y-1">
          {tripNotice.warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      )}

      {loadError && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
          {loadError}
        </div>
      )}

      {loading && (
        <div className="text-center py-12 text-slate-500">Loading trips...</div>
      )}

      {/* Trips Table */}
      {!loading && activeTab === 'trips' && (
        <div className="bg-white rounded-lg border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-900">Route</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-900">Truck</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-900">Party</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-900">Amount</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-900">Status</th>
                  <th className="px-6 py-3 text-left text-sm font-semibold text-slate-900">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredTrips.map((trip) => {
                  const tripId = trip._id || trip.id;
                  return (
                  <tr key={tripId} className="hover:bg-slate-50 transition-colors">
                    <td
                      className="px-6 py-4 text-sm font-medium text-blue-600"
                      title={routeLabel(trip) && `${trip.fromLocation || '—'} → ${trip.toLocation || '—'}`}
                    >
                      {routeLabel(trip) || '—'}
                    </td>
                    <td className="px-6 py-4 text-sm text-slate-700">{trip.truck}</td>
                    <td className="px-6 py-4 text-sm text-slate-700">{trip.partyName}</td>
                    <td className="px-6 py-4 text-sm font-semibold text-slate-900">
                      ₹{trip.amount.toLocaleString()}
                      {overwrittenFreight(trip) && (
                        <p className="text-xs font-normal text-amber-700">
                          Check freight: quantity × rate is {formatCurrency(overwrittenFreight(trip))}
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <span className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(trip.status)}`}>
                        {trip.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-sm">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => openPaymentModal(trip)}
                          className="p-2 hover:bg-blue-50 text-blue-600 rounded transition-colors"
                          title="Payments"
                        >
                          <IndianRupee className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => handleDownload(tripId, 'lr')}
                          disabled={downloading === `${tripId}:lr`}
                          className="p-2 hover:bg-amber-50 text-amber-600 rounded transition-colors disabled:opacity-50"
                          title="Download Lorry Receipt"
                        >
                          <Download className="w-4 h-4" />
                        </button>
                        {trip.tripOrder && can('trips', 'read') && (
                          <button
                            onClick={() => navigate(`/trips/${trip.tripOrder}`)}
                            className="p-2 hover:bg-indigo-50 text-indigo-600 rounded transition-colors"
                            title="Open trip (status, expenses, delivery)"
                          >
                            <ClipboardList className="w-4 h-4" />
                          </button>
                        )}
                        {can('billing', 'update') && (
                          <button
                            onClick={() => navigate(`/add-new-trip/${tripId}`)}
                            className="p-2 hover:bg-slate-200 text-slate-600 rounded transition-colors"
                            title="Edit"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {can('billing', 'delete') && (
                          <button
                            onClick={() => handleDeleteTrip(trip)}
                            className="p-2 hover:bg-red-50 text-red-600 rounded transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Documents Tab */}
      {!loading && activeTab === 'documents' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredTrips.map((trip) => {
            const tripId = trip._id || trip.id;
            return (
            <div key={tripId} className="bg-white rounded-lg border border-slate-200 p-6">
              <div className="mb-4">
                <h3 className="text-lg font-semibold text-slate-900">
                  {trip.lr || trip.bill || routeLabel(trip) || 'No LR number'}
                </h3>
                <p className="text-sm text-slate-600">{trip.partyName}</p>
              </div>
              <div className="space-y-3">
                {DOCUMENT_TYPES.map(({ kind, label, color }) => (
                  <div key={kind} className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileText className={`w-5 h-5 ${color}`} />
                      <span className="text-sm font-medium">{label}</span>
                    </div>
                    <button
                      onClick={() => handleDownload(tripId, kind)}
                      disabled={downloading === `${tripId}:${kind}`}
                      title={`Download ${label}`}
                      className={`p-1 rounded transition-colors ${color} hover:bg-slate-100 disabled:opacity-50`}
                    >
                      {downloading === `${tripId}:${kind}` ? (
                        <span className="text-xs px-1">...</span>
                      ) : (
                        <Download className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                ))}
              </div>
            </div>
            );
          })}
        </div>
      )}


      {/* Payment Modal */}
      {showPaymentModal && selectedTrip && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl w-full max-w-md mx-4 max-h-[85vh] overflow-y-auto">
            <div className="p-6 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Payments</h2>
                <p className="text-sm text-slate-600">
                  {selectedTrip.lr ? `LR ${selectedTrip.lr} · ` : ''}{selectedTrip.partyName}
                </p>
              </div>
              <button
                onClick={() => setShowPaymentModal(false)}
                aria-label="Close"
                className="text-slate-500 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="p-6 space-y-4">
              <dl className="bg-slate-50 p-4 rounded-lg text-sm space-y-1">
                {[
                  ['Freight', selectedTrip.amount, true],
                  ['LR charges', selectedTrip.lrCharges, selectedTrip.lrCharges > 0],
                  [`GST ${selectedTrip.gstRate}%`, selectedTrip.paymentSummary.gst, selectedTrip.gstRate > 0],
                  ['Total', selectedTrip.paymentSummary.total, true],
                  ['Advance', selectedTrip.paymentSummary.advance, selectedTrip.paymentSummary.advance > 0],
                  ['Received so far', selectedTrip.paymentSummary.received, true],
                ].filter(([, , show]) => show).map(([label, value]) => (
                  <div key={label} className="flex justify-between">
                    <dt className="text-slate-600">{label}</dt>
                    <dd className="font-medium text-slate-900">{formatCurrency(value)}</dd>
                  </div>
                ))}
                <div className="flex justify-between border-t border-slate-200 pt-2 mt-2 text-base font-semibold text-slate-900">
                  <dt>Balance due</dt>
                  <dd>{formatCurrency(selectedTrip.paymentSummary.balance)}</dd>
                </div>
              </dl>

              {selectedTrip.payments?.length > 0 && (
                <ul className="divide-y divide-slate-200 border border-slate-200 rounded-lg text-sm">
                  {selectedTrip.payments.map((payment) => (
                    <li key={payment._id} className="flex items-center justify-between px-4 py-2">
                      <span className="text-slate-600">{formatDate(payment.date)} · {payment.mode}</span>
                      <span className="flex items-center gap-2 font-medium text-slate-900">
                        {formatCurrency(payment.amount)}
                        {can('billing', 'update') && (
                          <button
                            onClick={() => handleRemovePayment(payment)}
                            disabled={savingPayment}
                            title="Remove payment"
                            className="p-1 text-red-600 hover:bg-red-50 rounded disabled:opacity-60"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {paymentError && (
                <div className="bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg px-4 py-3">
                  {paymentError}
                </div>
              )}

              {selectedTrip.paymentSummary.balance <= 0.5 ? (
                <p className="text-sm font-medium text-green-700">This LR is fully paid.</p>
              ) : can('billing', 'update') && (
                <>
                  <div>
                    <label htmlFor="payment-amount" className="block text-sm font-medium text-slate-700 mb-2">Amount received (₹)</label>
                    <input
                      id="payment-amount"
                      type="number"
                      placeholder="0"
                      value={paymentForm.amount}
                      onChange={(e) => setPaymentForm((prev) => ({ ...prev, amount: e.target.value }))}
                      className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <p className="text-xs text-slate-500 mt-1">Enter less than the balance for a part payment.</p>
                  </div>
                  <div>
                    <label htmlFor="payment-mode" className="block text-sm font-medium text-slate-700 mb-2">Payment Method</label>
                    <select
                      id="payment-mode"
                      value={paymentForm.mode}
                      onChange={(e) => setPaymentForm((prev) => ({ ...prev, mode: e.target.value }))}
                      className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option>Cash</option>
                      <option>Cheque</option>
                      <option>Bank Transfer</option>
                      <option>UPI</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="payment-date" className="block text-sm font-medium text-slate-700 mb-2">Date</label>
                    <input
                      id="payment-date"
                      type="date"
                      value={paymentForm.date}
                      onChange={(e) => setPaymentForm((prev) => ({ ...prev, date: e.target.value }))}
                      className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div className="pt-4 flex gap-3">
                    <button
                      onClick={() => setShowPaymentModal(false)}
                      className="flex-1 px-4 py-2 border border-slate-200 text-slate-700 rounded-lg hover:bg-slate-50 transition-colors"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => handleRecordPayment()}
                      disabled={savingPayment}
                      className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-60"
                    >
                      {savingPayment ? 'Saving...' : 'Record Payment'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
        </div>
      </main>
    </div>
  );
}
