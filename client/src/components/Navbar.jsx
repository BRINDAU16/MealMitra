
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Menu,
  X,
  ShoppingBag,
  LogIn,
  LogOut,
  UserPlus,
} from 'lucide-react';
import MealMitraLogo from './MealMitraLogo';
import { useAuth } from '../context/AuthContext';

const navLinks = [
  { to: '/', label: 'Home' },
  { to: '/meals', label: 'Explore Meals' },
  { to: '/subscribe', label: 'Meal Plans' },
];

export default function Navbar() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const { user, isAuthenticated, isChef, isCustomer, loading, logout } = useAuth();
  const navigate = useNavigate();

  const showCart = !isAuthenticated || isCustomer;
  const applicationStatus = user?.chefProfile?.applicationStatus;

  const linkClasses = ({ isActive }) =>
    `text-sm font-medium transition-colors duration-150 ${
      isActive
        ? 'text-[#6F4E37] font-semibold'
        : 'text-[#2F2924]/80 hover:text-[#6F4E37]'
    }`;

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error('Logout request failed:', error);
    } finally {
      setMobileMenuOpen(false);
      navigate('/');
    }
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E8DFD1] bg-[#FFFDF9]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <MealMitraLogo />

        {/* Desktop navigation */}
        <nav
          className="hidden items-center gap-8 md:flex"
          aria-label="Main navigation"
        >
          {navLinks.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={linkClasses}
              end={item.to === '/'}
            >
              {item.label}
            </NavLink>
          ))}

          {isCustomer && (
            <NavLink to="/my-subscriptions" className={linkClasses}>
              My Subscriptions
            </NavLink>
          )}
        </nav>

        {/* Desktop actions */}
        <div className="hidden items-center gap-3 md:flex">
          {showCart && (
            <Link
              to="/cart"
              className="inline-flex items-center gap-2 rounded-full border border-[#E8DFD1] bg-[#F7F3EC] px-4 py-2 text-sm font-medium text-[#2F2924] transition hover:border-[#6F4E37]/40 hover:bg-[#EFE8DC]"
            >
              <ShoppingBag className="h-4 w-4 text-[#6F4E37]" />
              <span>Cart</span>
            </Link>
          )}

          {!loading && (
            isAuthenticated ? (
              <>
                {isChef && (
                  <Link
                    to="/chef/dashboard"
                    className="text-sm font-medium text-[#6F4E37] hover:text-[#583C29]"
                  >
                    Chef Dashboard
                  </Link>
                )}
                {isCustomer && (
                  <Link
                    to="/my-orders"
                    className="text-sm font-medium text-[#6F4E37] hover:text-[#583C29]"
                  >
                    My Orders
                  </Link>
                )}
                {isCustomer && applicationStatus === 'pending' && (
                  <Link to="/chef/application" className="text-sm font-medium text-[#6F4E37] hover:text-[#583C29]">
                    Application Status
                  </Link>
                )}
                {isCustomer && applicationStatus === 'rejected' && (
                  <>
                    <Link to="/chef/application" className="text-sm font-medium text-[#6F4E37] hover:text-[#583C29]">
                      Application Status
                    </Link>
                    <Link to="/chef/apply" className="text-sm font-medium text-[#6F4E37] hover:text-[#583C29]">
                      Reapply as Chef
                    </Link>
                  </>
                )}
                {isCustomer && !isChef && !applicationStatus && (
                  <Link to="/chef/apply" className="text-sm font-medium text-[#6F4E37] hover:text-[#583C29]">
                    Become a Chef
                  </Link>
                )}
                {user?.role === 'admin' && (
                  <Link
                    to="/admin/dashboard"
                    className="text-sm font-medium text-[#6F4E37] hover:text-[#583C29]"
                  >
                    Admin Dashboard
                  </Link>
                )}

                <span className="text-sm font-medium text-[#6F4E37]">
                  Welcome, {user.name}
                </span>

                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-2 rounded-full bg-[#6F4E37] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#583C29]"
                >
                  <LogOut className="h-4 w-4" />
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium text-[#6F4E37] transition hover:bg-[#F7F3EC]"
                >
                  <LogIn className="h-4 w-4" />
                  <span>Sign In</span>
                </Link>

                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-full bg-[#6F4E37] px-5 py-2 text-sm font-semibold text-[#FFFDF9] shadow-sm transition hover:bg-[#583C29]"
                >
                  <UserPlus className="h-4 w-4" />
                  Get Started
                </Link>
              </>
            )
          )}
        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-xl border border-[#E8DFD1] bg-[#FFFDF9] p-2 text-[#2F2924] md:hidden"
          aria-label={
            mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'
          }
          aria-expanded={mobileMenuOpen}
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </button>
      </div>

      {/* Mobile navigation drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-[#E8DFD1] bg-[#FFFDF9] px-4 py-4 md:hidden">
          <nav
            className="flex flex-col gap-3"
            aria-label="Mobile navigation"
          >
            {navLinks.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileMenuOpen(false)}
                className={({ isActive }) =>
                  `rounded-xl px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'bg-[#F7F3EC] text-[#6F4E37] font-semibold'
                      : 'text-[#2F2924] hover:bg-[#F7F3EC]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}

            {isCustomer && (
              <Link
                to="/my-subscriptions"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#2F2924] hover:bg-[#F7F3EC]"
              >
                My Subscriptions
              </Link>
            )}

            <div className="my-1 border-t border-[#E8DFD1]" />

            {showCart && (
              <Link
                to="/cart"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#2F2924] hover:bg-[#F7F3EC]"
              >
                <ShoppingBag className="h-4 w-4 text-[#6F4E37]" />
                View Cart
              </Link>
            )}

            {!loading && (
              isAuthenticated ? (
                <>
                  {isChef && (
                    <Link
                      to="/chef/dashboard"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#6F4E37] hover:bg-[#F7F3EC]"
                    >
                      Chef Dashboard
                    </Link>
                  )}
                  {isCustomer && (
                    <Link
                      to="/my-orders"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#6F4E37] hover:bg-[#F7F3EC]"
                    >
                      My Orders
                    </Link>
                  )}
                  {isCustomer && applicationStatus === 'pending' && (
                    <Link to="/chef/application" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#6F4E37] hover:bg-[#F7F3EC]">
                      Application Status
                    </Link>
                  )}
                  {isCustomer && applicationStatus === 'rejected' && (
                    <>
                      <Link to="/chef/application" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#6F4E37] hover:bg-[#F7F3EC]">
                        Application Status
                      </Link>
                      <Link to="/chef/apply" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#6F4E37] hover:bg-[#F7F3EC]">
                        Reapply as Chef
                      </Link>
                    </>
                  )}
                  {isCustomer && !isChef && !applicationStatus && (
                    <Link to="/chef/apply" onClick={() => setMobileMenuOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#6F4E37] hover:bg-[#F7F3EC]">
                      Become a Chef
                    </Link>
                  )}
                  {user?.role === 'admin' && (
                    <Link
                      to="/admin/dashboard"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-xl px-3 py-2.5 text-sm font-medium text-[#6F4E37] hover:bg-[#F7F3EC]"
                    >
                      Admin Dashboard
                    </Link>
                  )}

                  <div className="rounded-xl bg-[#F7F3EC] px-3 py-3 text-sm font-medium text-[#6F4E37]">
                    Welcome, {user.name}!
                  </div>

                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-[#2F2924] hover:bg-[#F7F3EC]"
                  >
                    <LogOut className="h-4 w-4 text-[#6F4E37]" />
                    Logout
                  </button>
                </>
              ) : (
                <>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-[#2F2924] hover:bg-[#F7F3EC]"
                  >
                    <UserPlus className="h-4 w-4 text-[#6F4E37]" />
                    Create Customer Account
                  </Link>

                  <div className="mt-2 grid grid-cols-2 gap-2.5">
                    <Link
                      to="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-xl border border-[#6F4E37] py-2.5 text-center text-sm font-semibold text-[#6F4E37]"
                    >
                      Sign In
                    </Link>

                    <Link
                      to="/register"
                      onClick={() => setMobileMenuOpen(false)}
                      className="rounded-xl bg-[#6F4E37] py-2.5 text-center text-sm font-semibold text-white"
                    >
                      Register
                    </Link>
                  </div>
                </>
              )
            )}
          </nav>
        </div>
      )}
    </header>
  );
}
