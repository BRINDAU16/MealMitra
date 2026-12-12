import { useEffect, useState } from 'react';
import api from '../services/api';
import ChefApplicationsPanel from '../components/ChefApplicationsPanel';

const tabs = ['Overview', 'Chefs', 'Chef Applications', 'Users', 'Orders', 'Subscriptions'];

const formatDate = (date) => date
  ? new Date(date).toLocaleDateString('en-IN')
  : '-';

const formatAmount = (amount) => `₹${Number(amount || 0).toLocaleString('en-IN')}`;

function StatCard({ title, value, note }) {
  return (
    <div className="rounded-xl border border-[#E8DFD1] bg-white p-5 shadow-sm">
      <p className="text-sm text-gray-500">{title}</p>
      <p className="mt-2 text-3xl font-bold text-[#6F4E37]">{value ?? 0}</p>
      {note && <p className="mt-1 text-xs text-gray-500">{note}</p>}
    </div>
  );
}

function Status({ children }) {
  const isGood = ['paid', 'delivered', 'active', 'confirmed', 'verified'].includes(
    String(children).toLowerCase()
  );

  return (
    <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
      isGood ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
    }`}>
      {children || 'Unknown'}
    </span>
  );
}

export default function AdminDashboardPage() {
  const [activeTab, setActiveTab] = useState('Overview');
  const [summary, setSummary] = useState({});
  const [recentOrders, setRecentOrders] = useState([]);
  const [users, setUsers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [pendingApplications, setPendingApplications] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const loadDashboard = async () => {
    try {
      setError('');
      const [summaryRes, usersRes, ordersRes, subscriptionsRes, applicationsRes] = await Promise.all([
        api.get('/admin/summary'),
        api.get('/admin/users'),
        api.get('/admin/orders'),
        api.get('/admin/subscriptions'),
        api.get('/admin/chef-applications', { params: { status: 'pending' } }),
      ]);

      setSummary(summaryRes.data.summary || {});
      setRecentOrders(summaryRes.data.recentOrders || []);
      setUsers(usersRes.data.users || []);
      setOrders(ordersRes.data.orders || []);
      setSubscriptions(subscriptionsRes.data.subscriptions || []);
      setPendingApplications(applicationsRes.data.count ?? applicationsRes.data.applications?.length ?? 0);
    } catch (err) {
      setError(err.response?.data?.message || 'Could not load the admin dashboard.');
    } finally {
      setLoading(false);
    }
  };

  const refreshPendingApplications = async () => {
    try {
      const response = await api.get('/admin/chef-applications', {
        params: { status: 'pending' },
      });
      setPendingApplications(
        response.data.count ?? response.data.applications?.length ?? 0
      );
    } catch (err) {
      setError(err.response?.data?.message || 'Could not refresh pending applications.');
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const handleUserStatus = async (user) => {
    const action = user.isActive ? 'deactivate' : 'activate';
    if (!window.confirm(`Are you sure you want to ${action} ${user.name}'s account?`)) {
      return;
    }

    try {
      await api.patch(`/admin/users/${user._id}/status`);
      setMessage(`${user.name}'s account was ${user.isActive ? 'deactivated' : 'activated'}.`);
      await loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update the account.');
    }
  };

  const handleChefVerification = async (chef) => {
    const action = chef.chefProfile?.isVerified ? 'remove verification from' : 'verify';
    if (!window.confirm(`Are you sure you want to ${action} ${chef.name}?`)) {
      return;
    }

    try {
      await api.patch(`/admin/chefs/${chef._id}/verification`);
      setMessage(`${chef.name}'s verification was updated.`);
      await loadDashboard();
    } catch (err) {
      setError(err.response?.data?.message || 'Could not update chef verification.');
    }
  };

  const chefs = users.filter((user) => user.role === 'chef');
  const customers = users.filter((user) => user.role === 'customer');

  if (loading) {
    return <div className="py-16 text-center text-gray-600">Loading admin dashboard...</div>;
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-[#9A7658]">MealMitra Management</p>
          <h1 className="mt-1 text-3xl font-bold text-[#2F2924]">Admin Dashboard</h1>
          <p className="mt-2 text-gray-600">Manage users, chef verification, orders and subscriptions.</p>
        </div>
        <button
          onClick={loadDashboard}
          className="rounded-lg border border-[#6F4E37] px-4 py-2 text-sm font-semibold text-[#6F4E37] hover:bg-[#F7F3EC]"
        >
          Refresh data
        </button>
      </div>

      {error && <div className="mt-6 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</div>}
      {message && <div className="mt-6 rounded-lg bg-green-50 p-3 text-sm text-green-700">{message}</div>}

      <div className="mt-8 flex flex-wrap gap-2 border-b border-[#E8DFD1] pb-3">
        {tabs.map((tab) => (
          <button
            key={tab}
            onClick={() => { setActiveTab(tab); setMessage(''); }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${
              activeTab === tab
                ? 'bg-[#6F4E37] text-white'
                : 'bg-white text-[#6F4E37] hover:bg-[#EFE8DC]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {activeTab === 'Overview' && (
        <div className="mt-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard title="Customers" value={summary.customers} />
            <StatCard title="Chefs" value={summary.chefs} note={`${summary.pendingChefs || 0} awaiting verification`} />
            <StatCard title="Active meals" value={summary.meals} />
            <StatCard title="Total orders" value={summary.orders} />
            <StatCard title="Subscriptions" value={summary.subscriptions} />
            <StatCard title="Chef approvals pending" value={summary.pendingChefs} />
            <StatCard title="Chef applications pending" value={pendingApplications} />
          </div>

          <section className="mt-8 rounded-xl border border-[#E8DFD1] bg-white p-5">
            <h2 className="text-xl font-semibold">Recent orders</h2>
            {recentOrders.length === 0 ? (
              <p className="mt-4 text-sm text-gray-500">No orders have been placed yet.</p>
            ) : (
              <div className="mt-4 overflow-x-auto">
                <table className="w-full min-w-[600px] text-left text-sm">
                  <thead className="border-b text-gray-500">
                    <tr><th className="py-3">Order</th><th>Customer</th><th>Chef</th><th>Amount</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {recentOrders.map((order) => (
                      <tr key={order._id} className="border-b last:border-0">
                        <td className="py-3 font-medium">{order.orderNumber || order._id.slice(-6)}</td>
                        <td>{order.customer?.name || '-'}</td>
                        <td>{order.chef?.name || '-'}</td>
                        <td>{formatAmount(order.totalAmount)}</td>
                        <td><Status>{order.status}</Status></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'Chefs' && (
        <section className="mt-6 rounded-xl border border-[#E8DFD1] bg-white p-5">
          <h2 className="text-xl font-semibold">Chef verification</h2>
          <p className="mt-1 text-sm text-gray-500">Review chef accounts and update their verification status.</p>
          <div className="mt-4 space-y-3">
            {chefs.length === 0 && <p className="text-sm text-gray-500">No chef accounts found.</p>}
            {chefs.map((chef) => (
              <div key={chef._id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#EFE8DC] p-4">
                <div>
                  <p className="font-semibold">{chef.name}</p>
                  <p className="text-sm text-gray-500">{chef.email}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Status>{chef.chefProfile?.isVerified ? 'Verified' : 'Pending'}</Status>
                    <Status>{chef.isActive ? 'Active' : 'Inactive'}</Status>
                  </div>
                </div>
                <button
                  onClick={() => handleChefVerification(chef)}
                  className="rounded-lg bg-[#6F4E37] px-4 py-2 text-sm font-semibold text-white hover:bg-[#583C29]"
                >
                  {chef.chefProfile?.isVerified ? 'Remove verification' : 'Verify chef'}
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {activeTab === 'Users' && (
        <section className="mt-6 rounded-xl border border-[#E8DFD1] bg-white p-5">
          <h2 className="text-xl font-semibold">Registered users</h2>
          <p className="mt-1 text-sm text-gray-500">{customers.length} customers and {chefs.length} chefs</p>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b text-gray-500">
                <tr><th className="py-3">Name</th><th>Email</th><th>Role</th><th>Status</th><th>Action</th></tr>
              </thead>
              <tbody>
                {users.filter((user) => user.role !== 'admin').map((user) => (
                  <tr key={user._id} className="border-b last:border-0">
                    <td className="py-3 font-medium">{user.name}</td>
                    <td>{user.email}</td>
                    <td className="capitalize">{user.role}</td>
                    <td><Status>{user.isActive ? 'Active' : 'Inactive'}</Status></td>
                    <td>
                      <button onClick={() => handleUserStatus(user)} className="font-semibold text-[#6F4E37] hover:underline">
                        {user.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'Orders' && (
        <section className="mt-6 rounded-xl border border-[#E8DFD1] bg-white p-5">
          <h2 className="text-xl font-semibold">All orders</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[750px] text-left text-sm">
              <thead className="border-b text-gray-500">
                <tr><th className="py-3">Order</th><th>Customer</th><th>Chef</th><th>Date</th><th>Amount</th><th>Payment</th><th>Order status</th></tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order._id} className="border-b last:border-0">
                    <td className="py-3 font-medium">{order.orderNumber || order._id.slice(-6)}</td>
                    <td>{order.customer?.name || '-'}</td>
                    <td>{order.chef?.name || '-'}</td>
                    <td>{formatDate(order.createdAt)}</td>
                    <td>{formatAmount(order.totalAmount)}</td>
                    <td><Status>{order.payment?.status}</Status></td>
                    <td><Status>{order.status}</Status></td>
                  </tr>
                ))}
                {orders.length === 0 && <tr><td colSpan="7" className="py-6 text-center text-gray-500">No orders found.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'Subscriptions' && (
        <section className="mt-6 rounded-xl border border-[#E8DFD1] bg-white p-5">
          <h2 className="text-xl font-semibold">All subscriptions</h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[650px] text-left text-sm">
              <thead className="border-b text-gray-500">
                <tr><th className="py-3">Customer</th><th>Plan</th><th>Start</th><th>End</th><th>Status</th><th>Payment</th></tr>
              </thead>
              <tbody>
                {subscriptions.map((subscription) => (
                  <tr key={subscription._id} className="border-b last:border-0">
                    <td className="py-3">{subscription.customer?.name || '-'}</td>
                    <td className="capitalize">{subscription.plan}</td>
                    <td>{formatDate(subscription.startDate)}</td>
                    <td>{formatDate(subscription.endDate)}</td>
                    <td><Status>{subscription.status}</Status></td>
                    <td><Status>{subscription.payment?.status}</Status></td>
                  </tr>
                ))}
                {subscriptions.length === 0 && <tr><td colSpan="6" className="py-6 text-center text-gray-500">No subscriptions found.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'Chef Applications' && (
        <ChefApplicationsPanel onApplicationReviewed={refreshPendingApplications} />
      )}
    </div>
  );
}
