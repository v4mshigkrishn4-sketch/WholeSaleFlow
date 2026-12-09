# WholeSaleFlow

Wholesale operations management built with Next.js, TypeScript and Supabase.

## Database deployment status
The initial WholeSaleFlow schema, role-protection and security-hardening migrations have been applied to the existing Supabase project. The previous schema was preserved; the new tables were added alongside it. Four starter categories were seeded. Review the Supabase Security Advisor before production use.

## Current foundation
- Email/password sign-in through Supabase Auth
- Dashboard shell and product catalogue
- Relational database migration for profiles, products, stock, suppliers, customers, purchase/sales orders, invoices, payments and audit logs
- Inventory and sales summary views
- Starter role-based row-level security policies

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
- `/manager` — manager: sales, purchasing, products, inventory, customers, suppliers and reports.
- `/inventory` — inventory staff: products, stock movements, suppliers and purchasing.
- `/sales` — sales staff: product catalogue, customers, sales orders and sales reports.
- `/customer` — customer portal: public product catalogue, own customer record, own orders and invoices.

New Auth users receive a profile with the default `sales_staff` role. To create a customer login, first create the Auth user in Supabase Dashboard → Authentication → Users. Then sign in as administrator, open **Users**, change that profile's role to **Customer**, and link it to the matching customer record. Customer login is enabled only after the link is assigned.

Role access is enforced in PostgreSQL RLS and role-filtered product views, not only by hiding navigation. Customer accounts cannot read other customers' orders or internal purchasing/supplier/stock-movement data. Never expose the Supabase service-role key in the browser.

## Security note
The migration enables RLS and provides starter policies for the initial UI. Before production use, review and tighten policies for least privilege, add audit coverage, and validate stock/order workflows. Do not treat the current starter policies as a completed security audit.

## Current implementation scope
The first UI iteration implements sign-in, dashboard summary, product listing and product creation. Sales/purchase order processing, invoice/payment workflows, supplier/customer CRUD, user administration, automated tests and deployment configuration remain follow-on work.
