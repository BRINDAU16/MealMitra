
import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

import {
  Search,
  Sparkles,
  Utensils,
  CalendarCheck2,
  Truck,
  ShieldCheck,
  Leaf,
  Clock,
  Wallet,
  ArrowRight,
  Star,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const HERO_SLIDES = [
  {
    image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?auto=format&fit=crop&w=1600&q=90',
    title: 'A taste of home, wherever you are.',
    subtitle: 'Freshly prepared meals made with the warmth of home kitchens.',
  },
  {
    image: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1600&q=90',
    title: 'Good food. Made with love.',
    subtitle: 'Discover comforting homemade meals from local chefs.',
  },
  {
    image: 'https://images.unsplash.com/photo-1565557623262-b51c2513a641?auto=format&fit=crop&w=1600&q=90',
    title: 'Your everyday meals, sorted.',
    subtitle: 'Enjoy delicious home-style food on your schedule.',
  },
];

const REGIONAL_CUISINES = [
  {
    name: 'South Indian',
    subtitle: 'Sambar, rasam, curd rice & crisp dosas',
    tag: 'Comfort Staples',
  },
  {
    name: 'North Indian',
    subtitle: 'Phulkas, dal tadka, rajma chawal & paneer',
    tag: 'Everyday Thalis',
  },
  {
    name: 'Maharashtrian',
    subtitle: 'Puran poli, varan bhaat, pithla & bhakri',
    tag: 'Homestyle Classics',
  },
  {
    name: 'Bengali',
    subtitle: 'Shukto, alu posto, kosha & steamed rice',
    tag: 'Regional Specials',
  },
];

const POPULAR_CATEGORIES = [
  'Lunch Thalis',
  'Dinner Combos',
  'Healthy Millet Bowls',
  'Breakfast Tiffins',
  'High-Protein Home Meals',
  'Festive Specials',
];

const HOW_IT_WORKS = [
  {
    step: '01',
    icon: Utensils,
    title: 'Discover Home Kitchens',
    description:
      'Browse daily menus prepared by verified neighbourhood home chefs using fresh, everyday ingredients.',
  },
  {
    step: '02',
    icon: CalendarCheck2,
    title: 'Order Once or Subscribe',
    description:
      'Place a single meal order or choose a flexible Daily, Weekly, or Monthly meal plan with pause control.',
  },
  {
    step: '03',
    icon: Truck,
    title: 'Delivered Warm on Time',
    description:
      'Pick your preferred delivery date and time slot, and track your meal from kitchen prep to your doorstep.',
  },
];

const WHY_CHOOSE_US = [
  {
    icon: Leaf,
    title: 'Zero Restaurant Excess',
    description:
      'Lighter oil, balanced spices, and mindful home-style cooking suitable for everyday eating.',
  },
  {
    icon: Wallet,
    title: 'Student & Pro Friendly',
    description:
      'Transparent pricing and subscription savings designed for hostels, PGs, and busy workweeks.',
  },
  {
    icon: Clock,
    title: 'Flexible Pause & Resume',
    description:
      'Travelling home for the weekend? Pause your active meal plan anytime with a single tap.',
  },
  {
    icon: ShieldCheck,
    title: 'Verified Home Chefs',
    description:
      'Every home kitchen is reviewed for cleanliness, hygiene standards, and consistent taste.',
  },
];

const PLAN_HIGHLIGHTS = [
  {
    name: 'Daily Meal Plan',
    duration: '1 Day',
    description: 'A flexible option for a single day.',
    badge: 'Try MealMitra',
  },
  {
    name: 'Weekly Meal Plan',
    duration: '7 Days',
    description: 'Plan your meals for the week ahead.',
    badge: 'Flexible Choice',
  },
  {
    name: 'Monthly Meal Plan',
    duration: '30 Days',
    description: 'A convenient option for everyday dining.',
    badge: 'Long-Term Choice',
  },
];

const TESTIMONIALS = [
  {
    name: 'Ananya Kulkarni',
    role: 'Engineering Student, Bengaluru',
    quote:
      'Living in a PG made me miss simple varan bhaat and phulkas. MealMitra feels like having a warm tiffin straight from home.',
  },
  {
    name: 'Rohan Deshmukh',
    role: 'Software Engineer, Koramangala',
    quote:
      'The weekly subscription saves me from ordering greasy takeout every night. Pausing meals when I travel is super convenient.',
  },
  {
    name: 'Meenakshi Iyer',
    role: 'Home Chef Partner',
    quote:
      'MealMitra lets me share my traditional South Indian home cooking with students nearby and manage daily orders cleanly.',
  },
];

const BACKEND_STATUS_CONFIG = {
  checking: {
    dot: 'bg-amber-400 animate-pulse',
    text: 'text-amber-700',
    badge: 'border-amber-200 bg-amber-50',
    label: 'Connecting to backend…',
  },
  connected: {
    dot: 'bg-[#7A9275]',
    text: 'text-[#4F654B]',
    badge: 'border-[#D1DFCE] bg-[#E9EFE7]',
    label: 'Backend & DB connected',
  },
  error: {
    dot: 'bg-red-400',
    text: 'text-red-700',
    badge: 'border-red-200 bg-red-50',
    label: 'Backend unreachable',
  },
};

function BackendStatusBadge() {
  const [status, setStatus] = useState('checking');
  const [dbName, setDbName] = useState(null);

  useEffect(() => {
    let cancelled = false;

    api
      .get('/health')
      .then((res) => {
        if (cancelled) return;

        const isOk =
          res.data?.success &&
          res.data?.database?.status === 'connected';

        setStatus(isOk ? 'connected' : 'error');
        setDbName(res.data?.database?.name ?? null);
      })
      .catch(() => {
        if (!cancelled) setStatus('error');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const cfg = BACKEND_STATUS_CONFIG[status];

  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold ${cfg.badge} ${cfg.text}`}
      title={
        status === 'connected' && dbName
          ? `MongoDB: ${dbName}`
          : undefined
      }
    >
      <span className={`h-2 w-2 rounded-full ${cfg.dot}`} />
      {cfg.label}
      {status === 'connected' && dbName && (
        <span className="opacity-60">· {dbName}</span>
      )}
    </span>
  );
}

export default function HomePage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [heroIndex, setHeroIndex] = useState(0);
  const [featuredMeals, setFeaturedMeals] = useState([]);
  const [mealsLoading, setMealsLoading] = useState(true);
  const [mealsError, setMealsError] = useState('');
  const [customerReviews, setCustomerReviews] = useState([]);

  const navigate = useNavigate();
  const { user, isChef } = useAuth();

  // Automatically change the hero banner every 5 seconds
  useEffect(() => {
    const interval = setInterval(() => {
      setHeroIndex((current) => (current + 1) % HERO_SLIDES.length);
    }, 5000);

    return () => clearInterval(interval);
  }, []);

  // Fetch featured meals from the backend
  useEffect(() => {
    let cancelled = false;

    const fetchFeaturedMeals = async () => {
      try {
        setMealsLoading(true);
        setMealsError('');

        const response = await api.get('/meals');
        const meals = response.data?.meals || [];

        if (!cancelled) {
          setFeaturedMeals(meals.slice(0, 4));
        }
      } catch (error) {
        if (!cancelled) {
          setMealsError('Unable to load featured meals right now.');
        }
      } finally {
        if (!cancelled) {
          setMealsLoading(false);
        }
      }
    };

    fetchFeaturedMeals();

    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch genuine customer reviews
  useEffect(() => {
    let cancelled = false;

    const fetchReviews = async () => {
      try {
        const response = await api.get('/orders/reviews');

        if (!cancelled) {
          setCustomerReviews(response.data?.reviews || []);
        }
      } catch (error) {
        console.error('Unable to load customer reviews:', error);
      }
    };

    fetchReviews();

    return () => {
      cancelled = true;
    };
  }, []);
  const handleSearch = (event) => {
    event.preventDefault();

    const trimmed = searchQuery.trim();

    navigate(
      trimmed
        ? `/meals?search=${encodeURIComponent(trimmed)}`
        : '/meals'
    );
  };

  const getMealPrice = (meal) => {
    const price = Number(meal.discountedPrice);

    if (price > 0 && price < Number(meal.price)) {
      return price;
    }

    return Number(meal.price);
  };

  return (
    <div className="bg-[#FFFDF9]">

      {/* HERO SECTION */}
      <section className="relative min-h-[600px] overflow-hidden bg-[#382216] sm:min-h-[650px]">

        {/* Background food image */}
        <img
          key={heroIndex}
          src={HERO_SLIDES[heroIndex].image}
          alt="Freshly prepared homemade Indian food"
          className="absolute inset-0 h-full w-full object-cover transition-opacity duration-700"
        />

        {/* Image overlays */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#29170F]/95 via-[#29170F]/75 to-[#29170F]/25" />

        <div className="absolute inset-0 bg-gradient-to-t from-[#29170F]/60 via-transparent to-[#29170F]/20" />

        <div className="relative mx-auto flex min-h-[600px] max-w-7xl flex-col justify-center px-5 py-16 sm:min-h-[650px] sm:px-8 lg:px-12">

          <div className="max-w-2xl space-y-7">

            {/* Label and backend status */}
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2 text-xs font-semibold tracking-wide text-[#FFE2B8] backdrop-blur-sm">
                <Sparkles className="h-4 w-4" />
                HOMEMADE WITH LOVE
              </span>

              <BackendStatusBadge />
            </div>

            {/* Main heading */}
            <div>
              <p className="mb-3 text-sm font-semibold uppercase tracking-[0.25em] text-[#E9B982]">
                A little taste of home
              </p>

              <h1 className="font-serif text-5xl font-bold leading-[1.12] tracking-tight text-[#FFF9F0] sm:text-6xl lg:text-7xl">
                {isChef
                  ? `Welcome, ${user?.name || 'Chef'}!`
                  : 'Homemade goodness, wherever life takes you.'}
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-white/85 sm:text-lg">
                {isChef
                  ? 'Share your kitchen creations, manage your meals and bring the comfort of home cooking to more people.'
                  : 'Missing the food you grew up with? Discover fresh, comforting homemade meals prepared by local home chefs.'}
              </p>
            </div>

            {/* Search */}
            {!isChef && (
              <form
                onSubmit={handleSearch}
                className="flex max-w-xl flex-col gap-2 rounded-2xl border border-white/30 bg-[#FFFDF9] p-2 shadow-xl sm:flex-row sm:items-center"
              >
                <div className="flex flex-1 items-center gap-3 px-3">
                  <Search className="h-5 w-5 shrink-0 text-[#805638]" />

                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search dosa, thalis, rajma chawal..."
                    className="w-full bg-transparent py-3 text-sm text-[#382216] placeholder:text-[#88796D] focus:outline-none"
                    aria-label="Search homemade meals"
                  />
                </div>

                <button
                  type="submit"
                  className="rounded-xl bg-[#75462C] px-7 py-3 text-sm font-semibold text-white transition hover:bg-[#59331F]"
                >
                  Find Meals
                </button>
              </form>
            )}

            {/* Role-based buttons */}
            <div className="flex flex-wrap gap-3 pt-1">
              {isChef ? (
                <>
                  <Link
                    to="/chef/dashboard"
                    className="inline-flex items-center gap-2 rounded-full bg-[#E9B982] px-7 py-3.5 text-sm font-bold text-[#382216] transition hover:bg-[#F5D1A6]"
                  >
                    Manage Your Kitchen
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                  <Link
                    to="/meals"
                    className="rounded-full border border-white/50 bg-white/10 px-7 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                  >
                    Explore Meals
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    to="/meals"
                    className="inline-flex items-center gap-2 rounded-full bg-[#E9B982] px-7 py-3.5 text-sm font-bold text-[#382216] transition hover:bg-[#F5D1A6]"
                  >
                    Explore Homemade Meals
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                  <Link
                    to="/subscribe"
                    className="rounded-full border border-white/50 bg-white/10 px-7 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
                  >
                    Explore Meal Plans
                  </Link>
                </>
              )}
            </div>

            {/* Trust messages */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-3 text-xs font-medium text-white/75 sm:text-sm">
              <span className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-[#E9B982]" />
                Local Home Chefs
              </span>

              <span className="flex items-center gap-2">
                <Utensils className="h-4 w-4 text-[#E9B982]" />
                Freshly Prepared
              </span>

              <span className="flex items-center gap-2">
                <CalendarCheck2 className="h-4 w-4 text-[#E9B982]" />
                Flexible Meal Plans
              </span>
            </div>
          </div>

          {/* Carousel controls */}
          <div className="absolute bottom-7 right-5 flex items-center gap-3 sm:right-10 lg:right-12">

            <button
              type="button"
              onClick={() =>
                setHeroIndex(
                  (current) =>
                    (current - 1 + HERO_SLIDES.length) % HERO_SLIDES.length
                )
              }
              aria-label="Previous banner"
              className="rounded-full border border-white/40 bg-black/20 p-3 text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>

            <div className="flex items-center gap-2">
              {HERO_SLIDES.map((slide, index) => (
                <button
                  key={slide.title}
                  type="button"
                  onClick={() => setHeroIndex(index)}
                  aria-label={`Show banner ${index + 1}`}
                  className={`h-2 rounded-full transition-all ${
                    heroIndex === index
                      ? 'w-8 bg-[#E9B982]'
                      : 'w-2 bg-white/60'
                  }`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={() =>
                setHeroIndex((current) => (current + 1) % HERO_SLIDES.length)
              }
              aria-label="Next banner"
              className="rounded-full border border-white/40 bg-black/20 p-3 text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              <ChevronRight className="h-5 w-5" />
            </button>

          </div>
        </div>
      </section>

      {/* POPULAR CATEGORIES */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#A36B43]">
              Curated For Everyday Cravings
            </p>

            <h2 className="mt-1 font-serif text-2xl font-bold text-[#382216] sm:text-3xl">
              Popular Meal Categories
            </h2>
          </div>

          <Link
            to="/meals"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#75462C] hover:underline"
          >
            See full menu
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-6 flex gap-3 overflow-x-auto pb-4">
          {POPULAR_CATEGORIES.map((category) => (
            <Link
              key={category}
              to={`/meals?category=${encodeURIComponent(category)}`}
              className="shrink-0 rounded-full border border-[#E8DFD1] bg-white px-5 py-3 text-sm font-medium text-[#382216] shadow-sm transition hover:-translate-y-0.5 hover:border-[#75462C] hover:text-[#75462C]"
            >
              {category}
            </Link>
          ))}
        </div>
      </section>

      {/* FEATURED MEALS */}
      <section className="border-y border-[#E8DFD1] bg-[#F7F0E7] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">

          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#A36B43]">
                Fresh From Our Kitchens
              </p>

              <h2 className="mt-1 font-serif text-2xl font-bold text-[#382216] sm:text-3xl">
                Featured Homemade Meals
              </h2>

              <p className="mt-2 text-sm text-[#6E6259]">
                Discover some delicious meals prepared by our home chefs.
              </p>
            </div>

            <Link
              to="/meals"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#75462C] hover:underline"
            >
              View all meals
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          {mealsLoading ? (
            <p className="mt-8 text-sm text-[#6E6259]">
              Loading delicious meals...
            </p>
          ) : mealsError ? (
            <p className="mt-8 text-sm text-red-600">{mealsError}</p>
          ) : featuredMeals.length === 0 ? (
            <p className="mt-8 text-sm text-[#6E6259]">
              No meals are available right now. Please check back soon!
            </p>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {featuredMeals.map((meal) => {
                const hasDiscount =
                  Number(meal.discountedPrice) > 0 &&
                  Number(meal.discountedPrice) < Number(meal.price);

                return (
                  <div
                    key={meal._id}
                    className="flex flex-col overflow-hidden rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
                  >
                    <img
                      src={
                        meal.images?.[0] ||
                        'https://placehold.co/600x400?text=Homemade+Meal'
                      }
                      alt={meal.name}
                      className="h-48 w-full object-cover transition duration-500 hover:scale-105"
                    />

                    <div className="flex flex-1 flex-col p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-lg font-bold text-[#382216]">
                          {meal.name}
                        </h3>

                        {hasDiscount && (
                          <span className="shrink-0 rounded-full bg-[#F6E5D1] px-2 py-1 text-xs font-semibold text-[#854D28]">
                            Offer
                          </span>
                        )}
                      </div>

                      <p className="mt-2 line-clamp-2 text-sm text-[#6E6259]">
                        {meal.description}
                      </p>

                      <div className="mt-3 flex items-center justify-between">
                        <div>
                          <span className="font-bold text-[#75462C]">
                            ₹{getMealPrice(meal)}
                          </span>

                          {hasDiscount && (
                            <span className="ml-2 text-xs text-[#6E6259] line-through">
                              ₹{meal.price}
                            </span>
                          )}
                        </div>

                        <span className="rounded-full bg-[#F7F0E7] px-2.5 py-1 text-xs text-[#6E6259]">
                          {meal.dietType || 'Homestyle'}
                        </span>
                      </div>

                      <Link
                        to="/meals"
                        className="mt-auto block pt-4 text-sm font-semibold text-[#75462C] hover:underline"
                      >
                        Explore this meal
                        <ArrowRight className="ml-1 inline h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* REGIONAL CUISINES */}
      <section className="border-y border-[#E8DFD1] bg-[#FFFDF9] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">

          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#A36B43]">
              Taste of Home
            </p>

            <h2 className="mt-1 font-serif text-2xl font-bold text-[#382216] sm:text-3xl">
              Explore regional kitchens from across India
            </h2>

            <p className="mt-2 text-sm text-[#6E6259] sm:text-base">
              Pick the flavours you grew up with—prepared authentically by home chefs from each region.
            </p>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {REGIONAL_CUISINES.map((cuisine) => (
              <Link
                key={cuisine.name}
                to={`/meals?cuisine=${encodeURIComponent(cuisine.name)}`}
                className="group flex flex-col justify-between rounded-2xl border border-[#E8DFD1] bg-[#F7F0E7] p-5 transition hover:-translate-y-1 hover:border-[#75462C]/50 hover:shadow-md"
              >
                <div>
                  <span className="inline-block rounded-full bg-[#F1DFC9] px-3 py-1 text-xs font-semibold text-[#854D28]">
                    {cuisine.tag}
                  </span>

                  <h3 className="mt-4 font-serif text-xl font-bold text-[#382216] group-hover:text-[#75462C]">
                    {cuisine.name}
                  </h3>

                  <p className="mt-1.5 text-sm text-[#6E6259]">
                    {cuisine.subtitle}
                  </p>
                </div>

                <span className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#75462C]">
                  Browse {cuisine.name}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#A36B43]">
            Simple & Reliable
          </p>

          <h2 className="mt-1 font-serif text-2xl font-bold text-[#382216] sm:text-3xl">
            How MealMitra Works
          </h2>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {HOW_IT_WORKS.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.step}
                className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-6 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#F1E3D4] text-[#75462C]">
                    <Icon className="h-5 w-5" />
                  </span>

                  <span className="font-serif text-2xl font-bold text-[#E8DFD1]">
                    {item.step}
                  </span>
                </div>

                <h3 className="mt-5 font-serif text-lg font-bold text-[#382216]">
                  {item.title}
                </h3>

                <p className="mt-2 text-sm leading-relaxed text-[#6E6259]">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* SUBSCRIPTION HIGHLIGHTS */}
      <section className="border-y border-[#E8DFD1] bg-[#F7F0E7] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">

          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#A36B43]">
                Stress-Free Daily Dining
              </p>

              <h2 className="mt-1 font-serif text-2xl font-bold text-[#382216] sm:text-3xl">
                Flexible Meal Subscription Plans
              </h2>
            </div>

            <Link
              to="/subscribe"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#75462C] hover:underline"
            >
              Compare all plans
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {PLAN_HIGHLIGHTS.map((plan) => (
              <div
                key={plan.name}
                className="flex flex-col justify-between rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-md"
              >
                <div>
                  <span className="inline-block rounded-full bg-[#F1DFC9] px-3 py-1 text-xs font-semibold text-[#854D28]">
                    {plan.badge}
                  </span>

                  <h3 className="mt-4 font-serif text-xl font-bold text-[#382216]">
                    {plan.name}
                  </h3>

                  <p className="mt-1 text-xs font-medium text-[#6E6259]">
                    {plan.duration}
                  </p>

                  <p className="mt-4 font-serif text-xl font-bold text-[#75462C]">
                    Flexible Preferences
                  </p>

                  <p className="mt-3 text-sm leading-relaxed text-[#6E6259]">
                    {plan.description}
                  </p>

                  <ul className="mt-5 space-y-2 text-sm text-[#382216]/85">
                    {[
                      'Choose your food preference',
                      'Select preferred days and slots',
                      'Pause or resume your plan',
                    ].map((benefit) => (
                      <li key={benefit} className="flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#A36B43]" />
                        <span>{benefit}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  to="/subscribe"
                  className="mt-6 block rounded-xl bg-[#75462C] py-3 text-center text-sm font-semibold text-[#FFFDF9] transition hover:bg-[#59331F]"
                >
                  Choose {plan.name.split(' ')[0]} Plan
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* WHY CHOOSE MEALMITRA */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">

        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#A36B43]">
            Built For Everyday Health
          </p>

          <h2 className="mt-1 font-serif text-2xl font-bold text-[#382216] sm:text-3xl">
            Why Choose MealMitra?
          </h2>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {WHY_CHOOSE_US.map((feature) => {
            const Icon = feature.icon;

            return (
              <div
                key={feature.title}
                className="rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-5 transition hover:shadow-md"
              >
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#F1E3D4] text-[#75462C]">
                  <Icon className="h-5 w-5" />
                </span>

                <h3 className="mt-4 font-serif text-base font-bold text-[#382216]">
                  {feature.title}
                </h3>

                <p className="mt-1.5 text-sm leading-relaxed text-[#6E6259]">
                  {feature.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      
      {/* CUSTOMER REVIEWS */}
      <section className="border-t border-[#E8DFD1] bg-[#F7F0E7] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">

          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#A36B43]">
              Community Stories
            </p>

            <h2 className="mt-1 font-serif text-2xl font-bold text-[#382216] sm:text-3xl">
              Loved by Our Customers
            </h2>

            <p className="mt-2 text-sm text-[#6E6259]">
              Real experiences shared by people who have ordered from MealMitra.
            </p>
          </div>

          {customerReviews.length > 0 ? (
            <div className="mt-8 grid gap-6 md:grid-cols-3">
              {customerReviews.map((item) => (
                <div
                  key={item._id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-6 shadow-sm"
                >
                  <div>
                    <div className="flex gap-1 text-[#B47A45]">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`h-4 w-4 ${
                            star <= item.rating
                              ? 'fill-current'
                              : 'fill-none'
                          }`}
                        />
                      ))}
                    </div>

                    <p className="mt-4 text-sm leading-relaxed text-[#382216]/90">
                      &ldquo;{item.comment}&rdquo;
                    </p>

                    <p className="mt-3 text-xs font-medium text-[#A36B43]">
                      Ordered: {item.mealName}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-[#E8DFD1] pt-3">
                    <p className="text-sm font-semibold text-[#382216]">
                      {item.name}
                    </p>

                    <p className="text-xs text-[#6E6259]">
                      Verified MealMitra Customer
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="mt-8 rounded-2xl border border-[#E8DFD1] bg-[#FFFDF9] p-8 text-center">
              <Star className="mx-auto h-8 w-8 text-[#B47A45]" />

              <h3 className="mt-3 font-serif text-lg font-bold text-[#382216]">
                Your experience matters!
              </h3>

              <p className="mt-2 text-sm text-[#6E6259]">
                Customer reviews will appear here once delivered orders are reviewed.
              </p>
            </div>
          )}

        </div>
      </section>


    </div>
  );
}
