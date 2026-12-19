# Zari & Ivory — REST API Reference

Base URL: `/api`  
Authentication: Firebase Auth ID token passed via `Authorization: Bearer <token>`.  
Rate limit: 240 requests / minute per IP (sliding window).

## Roles (RBAC)
- `CUSTOMER`: Self-service portal (orders, invoices, payments, returns, wishlist, loyalty, support).
- `CASHIER`, `INVENTORY_STAFF`, `ACCOUNTANT`, `MANAGER`, `STORE_ADMIN`, `SUPER_ADMIN`: Staff access to `/api/admin/*` scoped by permission checks.
- First signed-in Google account (or `INITIAL_ADMIN_EMAIL`) automatically receives `SUPER_ADMIN`.

## Public Storefront Endpoints
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness check |
| `GET` | `/api/storefront/meta` | Settings, categories, branches, active coupons |
| `GET` | `/api/banners` | Active Website CMS banners (`ANNOUNCEMENT`, `HERO`, `PROMO`) |
| `GET` | `/api/products` | Active catalog with variants, stock, category & tax rate |
| `GET` | `/api/products/:identifier` | Single product by ID or slug with reviews |
| `POST` | `/api/coupons/validate` | Validate promo code against cart subtotal |
| `POST` | `/api/gift-cards/validate` | Validate gift card balance and expiry |
| `POST` | `/api/carts/heartbeat` | Sync abandoned cart snapshot |
| `POST` | `/api/newsletter` | Subscribe email to newsletter |
| `GET` | `/api/track-order?code=...` | Public order/invoice status lookup |
| `POST` | `/api/orders/online-checkout` | Transactional checkout with atomic stock deduction, GST calculation, optional coupon & gift card redemption |

## Authenticated Customer Endpoints (`requireAuth`)
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/auth/me` | Get/sync current user profile & role |
| `PATCH` | `/api/auth/profile` | Update full name / phone |
| `GET` | `/api/customer/orders` | List signed-in customer orders & invoices |
| `POST` | `/api/customer/orders/:id/cancel` | Cancel eligible order & restore stock |
| `GET` / `POST` | `/api/customer/returns` | List or submit return/exchange requests |
| `GET` / `POST` / `DELETE` | `/api/customer/addresses` | Manage saved addresses |
| `GET` / `POST` | `/api/customer/wishlist` | Read or toggle wishlist items |
| `POST` | `/api/products/:id/reviews` | Submit product review |
| `GET` | `/api/customer/payments` | Payment transaction history |
| `GET` | `/api/customer/loyalty` | Loyalty balance & points activity ledger |
| `GET` | `/api/customer/notifications` | Order & account notifications |
| `GET` / `POST` | `/api/customer/support` | View or submit support tickets |

## Admin, POS & Back-Office Endpoints (`requireAuth` + `requireRole`)
| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/admin/dashboard` | Live KPIs, sales trend, category split, payment breakdown, low stock |
| `POST` | `/api/admin/pos/bills` | Atomic POS invoice generation (GST/non-GST, CGST/SGST/IGST, split/partial/credit payments, stock deduction) |
| `GET` | `/api/admin/orders` | All online & POS orders with items & payments |
| `PATCH` | `/api/admin/orders/:id/status` | Update fulfillment status |
| `POST` | `/api/admin/orders/:id/payments` | Record partial/balance payment |
| `GET` | `/api/admin/payments` | Full payments ledger |
| `POST` | `/api/admin/categories` | Add storefront category |
| `POST` | `/api/admin/products` | Create product & opening variant |
| `POST` | `/api/admin/products/:id/variants` | Add new size/color variant to existing product |
| `GET` | `/api/admin/inventory/movements` | Stock movement audit ledger |
| `GET` | `/api/admin/inventory/branch-stock` | Branch-level stock snapshot |
| `POST` | `/api/admin/inventory/adjust` | Manual stock adjustment / damaged write-off |
| `POST` | `/api/admin/inventory/transfer` | Inter-branch stock transfer |
| `GET` / `POST` | `/api/admin/suppliers` | List or add suppliers |
| `POST` | `/api/admin/suppliers/:id/payments` | Settle supplier payable balance |
| `GET` / `POST` | `/api/admin/purchases` | Record purchase orders & auto-restock |
| `GET` / `POST` | `/api/admin/customers` | Customer CRM directory & quick add |
| `GET` | `/api/admin/customers/:id/details` | Full CRM profile, LTV, AOV, orders, notes, loyalty |
| `POST` | `/api/admin/customers/:id/notes` | Log call/WhatsApp/in-store CRM note |
| `GET` / `POST` | `/api/admin/expenses` | Record & list operating expenses |
| `GET` / `POST` | `/api/admin/returns` | List returns; `/:id/process` approves, restocks & issues credit note |
| `GET` / `POST` | `/api/admin/coupons` | Manage promo coupons |
| `GET` / `POST` | `/api/admin/gift-cards` | Issue & inspect gift cards |
| `GET` / `PATCH` | `/api/admin/website-banners` | Manage live announcement/hero/promo banners |
| `GET` | `/api/admin/marketing/overview` | Newsletter subscribers, abandoned carts & gift cards |
| `GET` / `POST` | `/api/admin/employees` | Staff records; `/:id/attendance` updates attendance |
| `GET` / `PATCH` | `/api/admin/support-tickets` | View & resolve customer support tickets |
| `GET` | `/api/admin/notifications` | Store notifications feed |
| `GET` / `PATCH` | `/api/admin/settings` | Boutique info, invoice prefix, shipping, terms |
| `POST` | `/api/admin/tax-rates` | Add configurable GST tax slab |
| `GET` / `POST` | `/api/admin/branches` | List or add boutique branches |
| `GET` / `PATCH` | `/api/admin/users` | RBAC user management (`SUPER_ADMIN` changes roles) |
| `GET` | `/api/admin/audit-logs` | Financial & security audit trail |
