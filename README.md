# MealMitra

**Homemade meals. A little taste of home.**

MealMitra is a full-stack MERN application that connects customers with local home chefs, making affordable, home-cooked meals accessible to students and working professionals living away from home.

Customers can explore homemade meals, place orders, manage meal subscriptions, track orders, and share reviews. Home chefs can manage their meals and incoming orders, while administrators oversee platform operations and chef applications.

## Live Demo

- **Frontend:** https://mealmitra-frontend.onrender.com
- **Backend API:** https://mealmitra-backend-64n0.onrender.com
- **API Health Check:** https://mealmitra-backend-64n0.onrender.com/api/health

*Note: The hosted application may not always reflect the latest changes on the development branch.*

## Key Features

### Customer
- User registration and login with JWT authentication.
- Browse meals and filter by food categories, cuisine, and dietary preferences.
- View meal details, pricing, and availability.
- Add meals to the cart and manage quantities.
- Place orders using Cash on Delivery or Razorpay Test Mode.
- View order history and track order status.
- Cancel eligible orders.
- Subscribe to daily, weekly, and monthly meal plans.
- Pause, resume, skip, and cancel subscriptions.
- Submit ratings and reviews for delivered orders.
- View customer reviews on the homepage.
- Apply to become a home chef.

### Home Chef
- Dedicated chef dashboard.
- Add, update, and manage meals.
- Manage meal availability.
- View incoming customer orders.
- Update order statuses.
- Access customer and order information relevant to their meals.

### Admin
- Dedicated admin dashboard.
- Manage users and platform operations.
- Manage meal and order information.
- Review and approve or reject home chef applications.

### Payments
- Cash on Delivery (COD) support.
- Razorpay Test Mode integration for online order payments.
- Server-side payment signature verification.
- Payment status verification before confirming successful online checkout.
- Idempotency handling to help prevent duplicate payment-order creation.

**Payment note:** Razorpay is configured for testing and academic demonstration. Live payments, automated payment reconciliation, and refund processing are not yet production-ready. Do not use live payment credentials with this version.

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
| Image Storage | Cloudinary |
| Payment Gateway | Razorpay (Test Mode) |
| Deployment | Render |

## Project Structure

```text
MealMitra/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── pages/
│   │   └── utils/
│   └── tests/
│
├── server/
│   ├── config/
│   ├── controllers/
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── tests/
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
- A Cloudinary account for image uploads
- Razorpay Test Mode credentials for online payment testing

### 1. Clone the repository

```bash
git clone https://github.com/BRINDAU16/MealMitra.git
cd MealMitra
```

### 2. Set up the backend

```bash
cd server
npm install
```

Use `server/.env.example` as a reference and create a `.env` file inside the `server/` directory.

Configure the required environment variables:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_secure_jwt_secret
JWT_EXPIRES_IN=your_jwt_expiry
NODE_ENV=development
CLIENT_URL=http://localhost:5173

CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret

RAZORPAY_KEY_ID=your_razorpay_test_key_id
RAZORPAY_KEY_SECRET=your_razorpay_test_key_secret
```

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

The main data models include:

- User
- Address
- Meal
- Cart
- Order
- Subscription
- PaymentCheckout

The application supports both a local MongoDB database and MongoDB Atlas.

**Important:** The development seed script is intended only for local development. It clears existing application collections before inserting sample data. Never run it against the production database.

## Authentication and Security

- JWT-based authentication.
- Password hashing using bcryptjs.
- Role-based access control and protected routes.
- Server-side input validation.
- Customer and chef capability checks.
- Environment variables for sensitive configuration.
- Server-side Razorpay payment verification.
- Payment ownership and amount validation.

## Testing

The project includes backend and frontend tests covering important application workflows, including authentication, order handling, payment verification, and checkout behaviour.

The latest verification completed successfully:

- **Backend:** 27 tests passed.
- **Frontend:** 8 tests passed.
- **Frontend production build:** Successful.

Run the backend tests from the `server/` directory:

```bash
npm test
```

Run the frontend tests from the `client/` directory:

```bash
npm test
```

## Deployment

The application uses:

- **Render:** Frontend and backend hosting.
- **MongoDB Atlas:** Cloud database.
- **Cloudinary:** Image storage.
- **Razorpay:** Test Mode online payments.

The frontend communicates with the deployed backend through the configured API URL.

## Future Enhancements

- Production-ready payment reconciliation and refund management.
- Real-time delivery updates.
- Progressive Web App (PWA) support.
- Dedicated mobile application.
- Additional analytics and reporting features.

## Contributors

Developed collaboratively as a Full Stack Development mini-project.

## License

This project was developed for academic purposes.