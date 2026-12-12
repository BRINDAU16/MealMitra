# MealMitra
### Homemade meals. A little taste of home.

**MealMitra – A Homemade Meal Ordering and Subscription Management Platform**

MealMitra is a full-stack MERN web application that connects customers with local home chefs, making affordable, home-cooked meals more accessible to students and working professionals living away from home.

Customers can browse homemade meals, place orders, make online test payments, track orders and manage meal subscriptions. Home chefs can manage their meals and incoming orders, while administrators oversee users, meals, orders and chef applications.

---

## Live Demo

- **Frontend:** https://mealmitra-frontend.onrender.com
- **Backend API:** https://mealmitra-backend-64n0.onrender.com
- **API Health Check:** https://mealmitra-backend-64n0.onrender.com/api/health

The application is deployed using Render, with MongoDB Atlas for cloud database storage and Cloudinary for image management.

## Problem Statement

Students and working professionals living away from home often find it difficult to access affordable, regular and homely meals. Meanwhile, local home chefs may lack a dedicated platform to reach customers.

MealMitra addresses this problem by providing a common platform where customers can discover homemade meals and connect with local home chefs.

## Key Features

### Customer
- User registration and login.
- JWT-based authentication.
- Browse available homemade meals.
- Filter meals by cuisine, category and dietary preferences.
- View meal details, prices and availability.
- Add meals to the shopping cart and manage quantities.
- Place orders using Cash on Delivery or Razorpay Test Mode.
- View order history and track order status.
- Cancel eligible orders.
- Subscribe to daily, weekly and monthly meal plans.
- Pause, resume, skip and cancel subscriptions.
- Submit ratings and reviews for delivered orders.
- View customer reviews.
- Apply to become a home chef.

### Home Chef
- Dedicated chef dashboard.
- Add new meal listings.
- Edit and manage existing meals.
- Upload and replace meal images.
- Set meal prices and discounts.
- Manage availability days and meal slots.
- View incoming customer orders.
- Update order statuses.
- Access relevant customer and order information.

### Administrator
- Dedicated admin dashboard.
- Manage users and platform operations.
- Manage meal and order information.
- Review chef applications.
- Approve or reject applications submitted by customers who want to become home chefs.

### Payment Integration
- Cash on Delivery support.
- Razorpay Test Mode integration.
- Server-side payment signature verification.
- Payment status verification.
- Payment ownership and amount validation.
- Protection against duplicate payment-order creation.

**Payment note:** Razorpay is configured for Test Mode and academic demonstration. Test transactions do not represent actual live-money payments. Production payment reconciliation, automated recovery and refund processing are not yet fully implemented.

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
| Authentication | JWT, bcryptjs |
| Image Storage | Cloudinary |
| Payment Gateway | Razorpay Test Mode |
| Deployment | Render |

## System Architecture

MealMitra follows a client-server architecture.

1. **Frontend:** React provides the user interface and handles user interactions.
2. **Backend:** Node.js and Express process API requests, authenticate users, validate information and implement application logic.
3. **Database:** MongoDB stores users, meals, addresses, carts, orders, subscriptions and other application data.
4. **External Services:** Cloudinary stores meal images, while Razorpay provides the test payment interface.

**Application flow:**

User → React Frontend → Axios API Request → Express Backend → MongoDB Atlas

The backend sends the response to the frontend, which updates the displayed information.

## Project Structure

```text
MealMitra/
│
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

- Node.js and npm.
- Git.
- MongoDB local installation or MongoDB Atlas account.
- Cloudinary account for image uploads.
- Razorpay Test Mode credentials for online payment testing.

### 1. Clone the repository

```bash
git clone https://github.com/BRINDAU16/MealMitra.git
cd MealMitra
```

### 2. Configure the backend

```bash
cd server
npm install
```

Create a `.env` file inside the `server/` directory.

Configure the following environment variables:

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

Use your own credentials. Never commit `.env` files or expose API secrets.

Start the backend:

```bash
npm run dev
```

The backend runs at `http://localhost:5000`.

### 3. Configure the frontend

Open a second terminal:

```bash
cd client
npm install
```

Create a `.env` file inside the `client/` directory and configure:

```env
VITE_API_URL=http://localhost:5000/api
```

Start the frontend:

```bash
npm run dev
```

The frontend runs at `http://localhost:5173`.

## Database Models

The application uses MongoDB and Mongoose.

Important models include:

- User
- Address
- Meal
- Cart
- Order
- Subscription
- PaymentCheckout

MongoDB Atlas is used for the deployed application, while local MongoDB can be used during development.

**Important:** The development seed script is intended only for local development. It may clear existing application collections before inserting sample data. Never run seed or migration scripts against the production database.

## Authentication and Security

MealMitra implements several security and validation mechanisms:

- JWT-based user authentication.
- Password hashing using bcryptjs.
- Role-based access control and protected routes.
- Backend input validation.
- Customer and chef capability checks.
- Environment variables for sensitive configuration.
- Server-side payment signature verification.
- Payment ownership and amount validation.
- Image upload file type and size restrictions.

## Subscription Management

Customers can create and manage daily, weekly and monthly meal preferences.

Available subscription operations include:
- Create a subscription.
- View subscription details.
- Pause and resume.
- Skip a subscription.
- Cancel a subscription.

**Current limitation:** The application manages subscription records and their statuses. Automatic recurring order generation and scheduled delivery fulfillment are future enhancements.

## Testing and Verification

The project has undergone automated testing, build verification and manual testing.

### Automated verification

The independent project audit reported:

| Verification | Result |
|---|---|
| Backend automated tests | 32 passed |
| Frontend automated tests | 8 passed |
| JavaScript syntax checks | 36 files passed |
| Frontend production build | Successful |
| Git whitespace check | Passed |

### Manual verification

The following scenarios were also checked:

- User registration and login.
- Meal listing and browsing.
- Adding and managing meals through the chef dashboard.
- New meal image uploads.
- Replacing existing meal images.
- Editing meal details without replacing the existing image.
- Customer-facing display of newly added meals.
- Razorpay Test Mode UPI payment flow.

Automated tests and manual checks cover important application workflows, but they do not establish production readiness for every possible scenario.

## Deployment

MealMitra uses the following services:

- **Render:** Frontend and backend hosting.
- **MongoDB Atlas:** Cloud database.
- **Cloudinary:** Meal image storage.
- **Razorpay:** Test Mode payment integration.

The frontend communicates with the deployed Express backend through the configured API URL.

## Mobile Accessibility

MealMitra is a responsive web application that can be accessed through desktop and mobile browsers.

Users can open the deployed frontend on a smartphone and access its mobile-friendly interface.

A dedicated native Android or iOS application is not currently included in this implementation.

## Future Enhancements

Possible future improvements include:

- Dedicated Android and iOS mobile applications.
- Automated recurring subscription order generation.
- Scheduled delivery management.
- Real-time order and delivery notifications.
- Production-ready payment reconciliation and refund management.
- Improved payment recovery and webhook handling.
- Additional analytics and reporting features.

## Contributors

Developed collaboratively as a Full Stack Development mini-project.

**Project:** MealMitra – A Homemade Meal Ordering and Subscription Management Platform.

## License

This project was developed for academic purposes.
