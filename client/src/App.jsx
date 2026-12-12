
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';

import MainLayout from './layouts/MainLayout';
import HomePage from './pages/HomePage';
import StageRoadmapPage from './pages/StageRoadmapPage';
import RegisterPage from './pages/RegisterPage';
import LoginPage from './pages/LoginPage';
import MealsPage from './pages/MealsPage';
import ChefDashboardPage from './pages/ChefDashboardPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import OrderSuccessPage from './pages/OrderSuccessPage';
import MyOrdersPage from './pages/MyOrdersPage';
import TrackOrderPage from './pages/TrackOrderPage';
import SubscribePage from './pages/SubscribePage';
import MySubscriptionsPage from './pages/MySubscriptionsPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import ChefApplicationPage from './pages/ChefApplicationPage';
import ChefApplicationStatusPage from './pages/ChefApplicationStatusPage';
import { hasChefAccess, hasCustomerAccess } from './utils/auth';

function RoleProtectedRoute({ allowedRole, children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return <div className="p-8 text-center">Loading...</div>;
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const allowed =
    allowedRole === 'admin'
      ? user.role === 'admin'
      : allowedRole === 'chef'
        ? hasChefAccess(user)
        : allowedRole === 'customer'
          ? hasCustomerAccess(user)
          : user.role === allowedRole;

  if (!allowed) {
    return (
      <Navigate
        to={
          user.role === 'admin'
            ? '/admin/dashboard'
            : hasChefAccess(user)
              ? '/chef/dashboard'
              : allowedRole === 'chef'
                ? user.chefProfile?.applicationStatus
                  ? '/chef/application'
                  : '/chef/apply'
                : '/'
        }
        replace
      />
    );
  }

  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<MainLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/meals" element={<MealsPage />} />

          <Route path="/subscribe" element={<SubscribePage />} />

          <Route
            path="/my-subscriptions"
            element={
              <RoleProtectedRoute allowedRole="customer">
                <MySubscriptionsPage />
              </RoleProtectedRoute>
            }
          />

          <Route
            path="/chef/dashboard"
            element={
              <RoleProtectedRoute allowedRole="chef">
                <ChefDashboardPage />
              </RoleProtectedRoute>
            }
          />

          <Route
            path="/chef/apply"
            element={
              <RoleProtectedRoute allowedRole="customer">
                <ChefApplicationPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path="/chef/application"
            element={
              <RoleProtectedRoute allowedRole="customer">
                <ChefApplicationStatusPage />
              </RoleProtectedRoute>
            }
          />

          <Route
            path="/admin/dashboard"
            element={
              <RoleProtectedRoute allowedRole="admin">
                <AdminDashboardPage />
              </RoleProtectedRoute>
            }
          />

          <Route
            path="/plans"
            element={
              <StageRoadmapPage
                title="Meal Subscription Plans"
                stageLabel="Coming Soon"
                description="Choose flexible daily, weekly and monthly meal subscriptions."
              />
            }
          />

          <Route
            path="/cart"
            element={
              <RoleProtectedRoute allowedRole="customer">
                <CartPage />
              </RoleProtectedRoute>
            }
          />
          <Route
            path="/checkout"
            element={
              <RoleProtectedRoute allowedRole="customer">
                <CheckoutPage />
              </RoleProtectedRoute>
            }
          />
          <Route path="/order-success" element={<OrderSuccessPage />} />

          <Route
            path="/my-orders"
            element={
              <RoleProtectedRoute allowedRole="customer">
                <MyOrdersPage />
              </RoleProtectedRoute>
            }
          />

          <Route path="/track-order/:id" element={<TrackOrderPage />} />

          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          <Route
            path="*"
            element={
              <StageRoadmapPage
                title="Page Not Found"
                stageLabel="404"
                description="The page you are looking for does not exist."
              />
            }
          />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
