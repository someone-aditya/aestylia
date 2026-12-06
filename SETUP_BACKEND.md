# AESTYLIA — Backend, Auth, Promo & Payment Setup Guide (₹0 Stack)

AESTYLIA runs as a static GitHub Pages-compatible storefront backed by **Firebase Authentication** and **Cloud Firestore (Spark free tier)**. Zero recurring server costs are required.

---

## 1. Firebase Spark-Plan Setup & Rules

- **Auth & Database Configuration**: `js/firebase-config.js` reads your web client config (`firebase-applet-config.json` / public client keys).
- **Security Rules (`firestore.rules`)**:
  - **Global default-deny**: `match /{document=**} { allow read, write: if false; }`
  - **Verified owner isolation**: All `/users/{userId}` documents and subcollections (`wishlist`, `bag`, `addresses`, `orders`) require `isVerifiedUser() && request.auth.uid == userId`.
  - **Pending-only immutable orders (`/users/{userId}/orders/{orderId}`)**:
    - Clients may create an order only with `status == 'pending'`, `payment_method` in `['whatsapp_inquiry', 'email_inquiry', 'razorpay_pending']`, `currency == '₹'`, valid `AE-YYYY-XXXXXX` ID, integer bounds (`subtotal >= 799`), and exact arithmetic (`total == subtotal - discount_amount`).
    - Clients can never set `paid` / `fulfilled` status or update/delete orders (`allow update, delete: if false;`). Server-side fulfillment or webhook verification updates order status via Firebase Admin SDK.
  - **Moderated reviews (`/product_reviews/{reviewId}`)**: Created strictly as `status == 'pending'` and `verified_purchase == false`.

---

## 2. Editable Catalog & Promo Registry

### Catalog (`src/data/products.js`)
- Single source of truth for the 3 confirmed Drop 001 pieces (`core` ₹799, `graphic` ₹899, `oversized` ₹999).
- Edit `specs.fabricComposition`, `specs.gsm`, and `specs.measurements` inside `window.AESTYLIA_CATALOG_DATA` once final mill measurements are verified.

### Promo Codes (`src/data/promos.js`)
- Default state: `window.AESTYLIA_PROMOS = {}` (zero fabricated or fake discounts).
- To activate a real campaign code:
  ```js
  window.AESTYLIA_PROMOS = {
      "DROP001": { type: "percent", value: 10, minSubtotal: 1500, label: "10% off Drop 001" }
  };
  ```
- Supported types: `"percent"` or `"flat"`, with optional `minSubtotal` in `₹`.

---

## 3. Checkout & Razorpay Integration (`src/services/payment.js`)

By default (`RAZORPAY_CONFIG.keyId === ""`), the 3-step checkout on `cart.html` operates at ₹0 infrastructure cost:
1. Saves pending orders to Firestore for signed-in verified members (or generates a local receipt for guest inquiries).
2. Generates a formatted order summary (`AE-YYYY-XXXXXX`) with **WhatsApp Dispatch**, **Email Dispatch**, **Print Receipt**, and **Download `.txt`** actions.

### Enabling Online Razorpay Checkout
1. Deploy a minimal backend endpoint (e.g. Firebase Cloud Function, Cloudflare Worker, or Express route) that creates a Razorpay Order using your secret key (`RAZORPAY_KEY_SECRET`, kept strictly server-side) and returns `{ id, amount }`.
2. Load Razorpay's official script (`https://checkout.razorpay.com/v1/checkout.js`) on `cart.html`.
3. Set `keyId` (your public `rzp_live_...` / `rzp_test_...` key) and `createOrderEndpoint` inside `RAZORPAY_CONFIG` in `src/services/payment.js`.
4. Verify Razorpay webhook signatures server-side before marking `/users/{userId}/orders/{orderId}` as paid.
