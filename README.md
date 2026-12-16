# WholeSaleFlow

Wholesale operations management built with Next.js, TypeScript and Supabase.

## Database deployment status
The initial WholeSaleFlow schema, role-protection and security-hardening migrations have been applied to the existing Supabase project. The previous schema was preserved; the new tables were added alongside it. Four starter categories were seeded. Review the Supabase Security Advisor before production use.

## Current foundation
- Email/password sign-in through Supabase Auth
- Role-specific dashboard workspaces and product catalogue
- Role-scoped PostgreSQL access, product read models and protected management aggregates
- Relational database migration for profiles, products, stock, suppliers, customers, purchase/sales orders, invoices, payments and audit logs
- Inventory and sales reporting views and role-checked database functions
- Department-specific row-level security policies

## Requirements
- Node.js 20+
- A Supabase project
- Git

## Local setup
1. Clone this repository.
2. Install dependencies: `npm install`
3. Copy `.env.example` to `.env.local`.
4. Add your Supabase project URL and anon/publishable key.
5. Apply the migration in `supabase/migrations/202612090001_wholesaleflow_core.sql` using the Supabase SQL editor or Supabase CLI.
6. Run the seed SQL in `supabase/seed.sql`.
7. Start the app: `npm run dev`
8. Open http://localhost:3000.

## Authentication and role workspaces
Successful sign-ins are routed from the protected `profiles.role` field to separate workspace routes:
- `/admin` — administrator: all modules, team role management and full business visibility.

- `/manager` — manager: management overview and aggregate business reports; no direct departmental operations.
- `/inventory` — inventory staff: products, stock movements, suppliers and purchasing.
- `/sales` — sales staff: product catalogue, customers, sales orders and sales reports.
- `/customer` — customer portal: public product catalogue, own customer record, own orders and invoices.

New Auth users receive a profile with the default `sales_staff` role. To create a customer login, first create the Auth user in Supabase Dashboard → Authentication → Users. Then sign in as administrator, open **Users**, change that profile's role to **Customer**, and link it to the matching customer record. Customer login is enabled only after the link is assigned.

Role access is enforced in PostgreSQL RLS and role-checked database functions, not only by hiding navigation. Customers cannot read other customers' orders or internal purchasing, supplier or stock-movement data. Never expose the Supabase service-role key in the browser.


## Demo dataset and walkthrough scenarios

The connected Supabase database includes fictional demonstration records for a Bengaluru wholesale business. Demo records use the `WF-DEMO-` prefix for easy identification; example email addresses use the reserved `.example.demo` suffix. These are not real customers or suppliers.

To add or restore the repeatable scenario dataset after applying the schema and base seed, run `supabase/demo_scenarios.sql` in the Supabase SQL Editor. The script uses stable demo SKUs, order numbers and payment references so it can be re-run without duplicating its records.

The scenarios include:
- **Product and stock variety:** 10 additional products across beverages, cleaning, electronics, safety and stationery; opening balances and replenishment receipts; stock levels above, near and below reorder thresholds can be explored as you adjust stock.
- **Supplier purchasing:** purchase orders in draft, submitted, confirmed, processing, partially fulfilled, fulfilled and cancelled states.
- **Customer sales:** sales orders in draft, submitted, confirmed, processing, partially fulfilled, fulfilled and cancelled states, with a mix of order dates and due dates.
- **Billing:** pending, partially paid, paid and failed invoice examples, with linked bank-transfer and UPI payment records.
- **Operational history:** linked purchase receipts and sales shipments appear in the stock movement ledger, so users can trace why quantities changed.

Suggested walkthrough:
1. Sign in as **Inventory Staff** and inspect Products, Inventory, Suppliers and Purchases. Open a partially fulfilled purchase order and compare its received stock movement with the ordered quantity.
2. Sign in as **Sales Staff** and inspect Customers, Sales Orders and Reports. Compare fulfilled, partially fulfilled, draft and cancelled orders.
3. Sign in as **Manager** and review the aggregate overview and reports without access to departmental operational screens.
4. Sign in as **Administrator** to inspect all records and manage user roles.
5. A **Customer** login must be linked to a customer record by an administrator before the customer portal can show that customer's own orders and invoices. Demo customer directory entries do not automatically create Auth logins.

## Security note
Role-specific policies and scoped data functions are implemented. Leaked-password protection remains a Supabase Auth setting to enable. Review Supabase Security Advisor findings and perform real-user browser testing before production use.

## Current implementation scope
The application includes role-specific dashboards, product and party management, inventory adjustments, sales and purchase orders, invoices, payments, reporting and user-role administration. Continue validating complete workflows with separate real-user sessions before production rollout.
