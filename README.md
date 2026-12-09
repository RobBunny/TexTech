# TexTech

TexTech is a React/Vite marketplace backed by FastAPI and MongoDB. It provides public business registration, email verification, role-based sessions and workspaces, supplier fabric listings, quotations, messaging, saved carts, orders, and shipment updates.

## Run locally

1. Merge the settings in `backend/.env.example` into `backend/.env` (or copy it if no `.env` exists) and set `MONGODB_URI` and a long random `TOKEN_SECRET`. Do not overwrite existing secrets or commit `.env`.
2. Install backend dependencies and start the API:

   ```powershell
   cd backend
   python -m pip install -r requirements.txt
   uvicorn main:app --reload
   ```

3. For local development without SMTP, set `APP_ENV=development` and `EMAIL_MODE=console` in `backend/.env`, then restart Uvicorn. Verification and recovery codes will be printed to the backend terminal and shown in the local UI. The verification screen has a resend button for accounts created before email was configured. Never use console mode in production. For real email, configure SMTP and leave `EMAIL_MODE` unset.
4. Start the frontend in another terminal:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

   Set `VITE_API_URL` if the API is not at `http://127.0.0.1:8000`.

## Privileged accounts and approvals

Administrator and authority roles are not available through public registration. An authorized server operator can provision them from the backend directory using `python provision_account.py administrator` or `python provision_account.py authority`; credentials are entered interactively and passwords are not echoed. Administrators can approve/reject pending foreign buyer and supplier accounts using their workspace.

Foreign buyers can browse fabrics while pending, but quotation requests and cart/order actions require account approval. Supplier listings are hidden until the supplier is approved.

## Payments and delivery

Orders remain unpaid until the payment provider confirms payment. The included Stripe Checkout adapter is enabled only when `PAYMENT_PROVIDER=stripe`, `STRIPE_SECRET_KEY`, and a valid `STRIPE_WEBHOOK_SECRET` are configured. Register `/api/payments/stripe/webhook` with Stripe and enable the `checkout.session.completed` event. Without this configuration, the API returns an explicit error and does not mark orders paid. No SSLCOMMERZ adapter is included.

Suppliers update order status, carrier, and tracking number from their workspace; buyers see the latest status and the event history. Prices and listings retain their configured USD or BDT currency.
