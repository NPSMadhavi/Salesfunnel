# HEXACHEM – APPLICATION B
## Product Sales Funnel, CRM & Order-to-Cash Management System

Hexachem Application B is an enterprise-grade B2B Sales Funnel, CRM, Sales Operations, Order Management, Finance Handoff, Procurement, Inventory Coordination, Logistics, Shipment Tracking, and Commission Eligibility Management System.

Built independently from Application A (BrutallyHired), it receives minimum approved employee identity events, enforces strict sales data isolation, guarantees multi-step order-to-cash workflow integrity, and calculates commission eligibility upon verified order closure.

---

## 1. System Architecture

```mermaid
flowchart TD
    subgraph Auth & Identity
        AppA[Application A: BrutallyHired] -- Signed Webhook (EmployeeActivated) --> Prov[App A Integration Webhook]
        Prov --> UserMgmt[User & RBAC Store]
    end

    subgraph Commercial Pipeline
        UserMgmt --> ProdSelect[Product Selection (1-3 Products)]
        ProdSelect --> CustMgmt[Customer Master & Duplicate Detection]
        CustMgmt --> LeadMgmt[Lead CRM & Activity Log]
        LeadMgmt --> OppPipeline[Opportunity Pipeline & Kanban]
        OppPipeline --> QuotEngine[Quotation Engine & PDF Gen]
        QuotEngine --> CustAccept[Customer Acceptance]
        CustAccept --> OrderDraft[Sales Order Submission]
    end

    subgraph Operations & Fulfillment
        OrderDraft --> SalesOps[Sales Operations Approval Queue]
        SalesOps --> FinInvoice[Finance: Tax Invoice & PDF Gen]
        FinInvoice --> PayReconcile{Full Payment or Credit Approved?}
        PayReconcile -- No (Partial / Unpaid) --> Hold[Hold Release]
        PayReconcile -- Yes --> Rel[Order Released]
        Rel --> InvCheck{Inventory Available?}
        InvCheck -- No (Shortage) --> Procure[Procurement: PR -> PO -> GRN]
        Procure --> InvStock[Stock Inward]
        InvStock --> InvCheck
        InvCheck -- Yes --> Reserve[Stock Reserved Atomically]
        Reserve --> Logistics[Logistics: Dispatch & Tracking]
        Logistics --> POD[Proof of Delivery & Customer Acceptance]
        POD --> Close[Clean Order Closure]
        Close --> Comm[Commission Eligibility Engine]
        Comm -- Export Batch --> AppAPayroll[Application A Payroll Integration]
    end
```

---

## 2. Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router v6, TanStack Query, React Hook Form, Zod, Lucide React
- **Backend**: Node.js, Express.js, TypeScript, Prisma ORM, JWT authentication, Zod validation, PDFKit
- **Database**: PostgreSQL (Prisma ORM schema with UUIDs, Decimal fields, foreign keys, and indexes) + SQLite schema for zero-dependency local testing
- **API Spec**: OpenAPI / Swagger 3.0 at `/api-docs`

---

## 3. Seeded Accounts & Persona Demo

| Role | Name | Email | Password | Scope & Responsibilities |
|---|---|---|---|---|
| **Sales Employee (A)** | Rajesh Sharma | `emp.a@hexachem.com` | `EmployeeA@12345` | North India territory. Assigned Products 1 & 2. Customers, Leads, Deals, Quotations, Orders, Commissions. |
| **Sales Employee (B)** | Ananya Patel | `emp.b@hexachem.com` | `EmployeeB@12345` | West India territory. Isolated from Employee A records. |
| **Sales Operations** | Vikram Malhotra | `salesops@hexachem.com` | `SalesOps@12345` | Order review queue, margin checks, chemical compliance checks, approve/reject. |
| **Finance / Accounts** | Pooja Mehta | `finance@hexachem.com` | `Finance@12345` | Tax invoices, payment verification, partial installments, release gating. |
| **Procurement / Logistics** | Amit Verma | `logistics@hexachem.com` | `Logistics@12345` | Warehouses, inventory reservations, purchase orders, shipments, POD. |
| **Super Admin** | Administrator | `admin@hexachem.com` | `Admin@12345` | Full system-wide configuration, access control, audit logs, commission exports. |

> **Persona Switcher**: The frontend includes a 1-click **"Switch Persona Demo"** dropdown in the top header, enabling reviewers to switch between Rajesh, Vikram, Pooja, Amit, and Super Admin in seconds.

---

## 4. Getting Started & Development

### 4.1 Prerequisites
- Node.js >= 20.x (verified on v24.21.0)
- npm >= 10.x

### 4.2 Installation
```bash
# From repository root
npm install
```

### 4.3 Database Synchronization & Seed
```bash
# Seed initial users, chemical catalog, warehouses, stock, and customers
npm --prefix Backend run seed
```

### 4.4 Run Development Servers
```bash
# Start Backend on http://localhost:5000 (with Swagger on http://localhost:5000/api-docs)
npm run dev:backend

# Start Frontend on http://localhost:3000
npm run dev:frontend
```

### 4.5 Execute Automated Test Suite
```bash
# Runs the complete 17 Acceptance Criteria test suite
npm test
```

---

## 5. Security & Isolation Matrix

1. **Backend Cross-Employee Isolation**: Sales Employee A cannot access Sales Employee B's customers, leads, opportunities, orders, or commission records. Enforced in `enforceSalesIsolation` middleware and database queries.
2. **Self-Approval Prevention**: An employee attempting to review or approve their own sales order receives an HTTP 403 Forbidden.
3. **Payment Release Gating**: Orders with advance payment policy remain locked and will NOT release to logistics if only partial payments are received. Full settlement or authorized credit approval is strictly mandatory.
4. **Idempotency & Replay Protection**: Application A webhook integration logs all provisioning events and verifies signatures to prevent duplicate or conflicting transactions.
5. **Employee Access Revocation**: When an employee is marked `SUSPENDED` or `EXITED`, login is blocked immediately, while all historical orders, invoices, and audit logs remain intact in the database.
