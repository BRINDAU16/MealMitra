# MealMitra

**Homemade meals. A little taste of home.**

MealMitra is a full-stack MERN application that connects customers with local home chefs, making affordable, home-cooked meals accessible to students and working professionals living away from home.

The platform allows customers to explore meals, place orders, manage subscriptions, track deliveries, and share reviews. Home chefs can manage their meals and incoming orders through their dashboard.

## Live Application

- **Frontend:** https://mealmitra-frontend.onrender.com
- **Backend API:** https://mealmitra-backend-64n0.onrender.com
- **API Health Check:** https://mealmitra-backend-64n0.onrender.com/api/health

## Features

### Customer
- User registration and login with JWT authentication
- Browse available meals and explore food categories
- View meal details, prices, and availability
- Add meals to cart and manage quantities
- Checkout validation for delivery details, payment method, meal availability, chef status, delivery date and slot, and current prices
- Pay online through Razorpay in test mode or choose Cash on Delivery
- View order and payment statuses, including pending and failed payments
- Track order status and cancel eligible orders
- Subscribe to meal plans with validation for plan, preferences, delivery details, address, and budget
- Pause, resume, skip, and cancel subscriptions
- Submit ratings and reviews for delivered orders
- View genuine customer reviews on the homepage

### Home Chef
- Dedicated chef dashboard
- Add, update, and manage meals
- View and manage incoming orders
- Update order statuses
- Manage meal availability

### Admin
- Protected admin dashboard with platform statistics
- View and manage users, chefs, orders, and subscriptions
- Verify or unverify chefs
- Activate or deactivate customer and chef accounts

## Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React.js, Vite |
| Styling | Tailwind CSS |
| Routing | React Router |
| HTTP Requests | Axios |
| Icons | Lucide React |
| Backend | Node.js, Express.js |
| Database | MongoDB, MongoDB Atlas |
| ODM | Mongoose |
| Authentication | JSON Web Tokens (JWT), bcryptjs |
| Online Payments | Razorpay (test mode), Cash on Delivery |
| Deployment | Render |

## Project Structure

```text
MealMitra/
├── client/
│   ├── public/
│   └── src/
│       ├── components/
│       ├── pages/
│       ├── context/
│       └── ...
│
├── server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── seed.js
│   └── server.js
│
└── README.md
```

## Getting Started

### Prerequisites

- Node.js and npm
- MongoDB local installation or a MongoDB Atlas account
- Git

### 1. Clone the repository

```bash
git clone https://github.com/AthenaAjeesh/MealMitra.git
cd MealMitra
```

### 2. Set up the backend

```bash
cd server
npm install
```

Create a `.env` file inside the `server/` directory:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_jwt_secret
NODE_ENV=development
CLIENT_URL=http://localhost:5173
RAZORPAY_KEY_ID=your_razorpay_test_key_id
RAZORPAY_KEY_SECRET=your_razorpay_test_key_secret
```

Razorpay test keys are optional if you only want to use Cash on Delivery. Generate test-mode keys in your Razorpay Dashboard and keep them in `server/.env`; never commit `.env` files or use live keys for local testing.

Start the backend:

```bash
npm run dev
```

The backend runs at `http://localhost:5000`.

### 3. Set up the frontend

Open a second terminal:

```bash
cd client
npm install
```

Create a `.env` file inside the `client/` directory:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the frontend:

```bash
npm run dev
```

The frontend runs at `http://localhost:5173`.

## Database

MealMitra uses MongoDB and Mongoose for data storage.

The application includes the following main data models:

- User
- Address
- Meal
- Cart
- Order
- Subscription

The database is configured to work with both a local MongoDB instance and MongoDB Atlas.

**Important:** The development seed script is intended only for local development. It clears existing application collections before inserting sample data. Never run it against the production database.

## Authentication and Security

- JWT-based authentication
- Password hashing using bcryptjs
- Role-based route protection
- Protected customer and chef operations
- Environment variables for sensitive configuration
- Server-side validation and error handling

## Payments

Online checkout creates a Razorpay order on the server and keeps the MealMitra order payment pending until the server verifies a captured payment. Razorpay-confirmed payment failures are recorded as failed; closing the checkout window leaves the payment pending because closing the window does not confirm a failed payment. Cash on Delivery remains available without Razorpay credentials.

Use Razorpay's test-mode payment details to exercise success and failure flows. Test mode simulates payments and does not charge real money. Do not put payment credentials in frontend environment variables or source code.

## Deployment

The application is deployed using:

- **Render:** Frontend and backend hosting
- **MongoDB Atlas:** Cloud database

The frontend communicates with the deployed backend through the configured API URL.

## Future Enhancements

- Progressive Web App (PWA) support
- Real-time delivery updates
- Dedicated mobile application

## Contributors

Developed as a Full Stack Development mini-project.

## License

This project was developed for academic purposes.
