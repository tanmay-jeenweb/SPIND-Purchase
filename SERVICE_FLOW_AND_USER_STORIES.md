# Service Purchase Flow & User Stories — SPIND ERP (`SPIND-Purchase`)

## 1. Executive Summary

In **SPIND ERP (`SPIND-Purchase`)**, **Material (Goods) Procurement** follows:

`PR → PR Approval → Quotation (RFQ & Comparison) → Master Promotion Gate → Purchase Order (PO) → PO Approval → GRN → QC → Stock & 3-Way Match`

By contrast, **Service Procurement does NOT go through GRN or QC** (only physical Material purchases go through GRN, QC, and Stock Book). Instead, **Service Purchases** follow the exact same upstream requisition, RFQ, Master gate, and PO approval pipeline, and then move directly from **Approved Service PO → Direct Service Billing (2-Way Match: Service PO ↔ Service Invoice)**:

`Service Master & Asset Tagging → Service Requisition (Service PR) → PR Approval → Service RFQ & Quote Comparison → Master Promotion Gate → Service Order (Service PO) → PO Approval → Service Execution & Spare Parts Log → Direct Service PO Billing (No GRN) → Service Reports (AMC / One-Time)`

This lets the company purchase external services—such as **repairing a washing machine** or buying an **Annual Maintenance Contract (AMC)**—with full budget approvals, competitive bidding, tax compliance (SAC & GST), and invoice verification, while keeping `GRN Master`, `QC Inspection`, `Stock Status`, and `Stock Book` strictly for physical materials.

---

## 2. Service Flow Overview (No GRN — Only Material Purchases Use GRN)

```mermaid
flowchart TD
    Start(["Need Identified: e.g., Washing Machine Repair or AMC"]) --> MasterCheck{"Service & Vendor in Master?"}

    MasterCheck -->|"Yes"| CreateSR["1. Raise Service Requisition (Service PR)<br/>Select Service Type: One-Time / AMC / Rate Contract<br/>Link Asset/Machine + Scope + Visits/Period"]
    MasterCheck -->|"No (Unlisted Service)"| ProvSR["1a. Raise Service PR with Provisional Service (PSRV-XXXX)<br/>or Ad-hoc Expense"]
    ProvSR --> SRApproval

    CreateSR --> SRApproval["2. PR Approval<br/>(PO / PR Approver)"]
    SRApproval -->|"Rejected"| EditSR["Return to Dept Requester for Revision"]
    SRApproval -->|"Approved"| RouteChoice{"Competitive RFQ or Direct Service PO?"}

    RouteChoice -->|"Competitive Bidding"| FloatRFQ["3. Float Service RFQ (Min 2 Vendors)<br/>Supports Provisional Vendor (UVND-XXXX)"]
    FloatRFQ --> CompareQuotes["4. Service Quote Comparison Matrix<br/>Compare Fee, GST %, Spares Included, SLA & L1"]
    CompareQuotes --> AwardVendor["5. Award Service Vendor"]

    RouteChoice -->|"Emergency / OEM Sole Vendor"| DirectSO["Direct Service PO (with Mandatory Reason)"]

    AwardVendor --> PromoGate{"6. Master Promotion Gate<br/>Unlisted Service (PSRV) or Provisional Vendor (UVND)?"}
    PromoGate -->|"Pending"| PromoteMaster["Master Data Admin Promotes to<br/>Service Master (SRV-XXX) & Vendor Master (VND-XXX)"]
    PromoteMaster --> CreateSO
    PromoGate -->|"All Verified"| CreateSO["7. Create Service Order / Service PO<br/>SAC Code, Intra/Inter GST, AMC Dates, SLA & Billing Schedule"]
    DirectSO --> CreateSO

    CreateSO --> SOApproval["8. Service PO Approval<br/>(PO / PR Approver)"]
    SOApproval --> Execution["9. Service Execution & Visit Log (SLOG-YYYY-XXXX — No GRN / No QC)<br/>Record One-Time Job OR Scheduled AMC Visit + Breakdown Call<br/>Track Any Spare Parts Changed (Included / Vendor Extra / Store Stock)"]

    Execution --> DirectBill["10. Direct Service PO Billing (Vendor Bills — No GRN)<br/>Link Service Log (Optional) or Enter Invoice, Job Sheet, Sign-Off & Billing Amount (₹)<br/>Include Any Extra Chargeable Spares -> Match Against Service PO Balance"]

    DirectBill --> AMCClose{"All Contract Balance Billed?"}
    AMCClose -->|"AMC Remaining Balance (Partially Billed)"| Execution
    AMCClose -->|"100% Billed"| Closed(["Service PO Closed -> Service Reports (AMC / One-Time / Asset Spares)"])
```

---

## 3. Supported Service Types & Engagement Models

A company purchases different types of services for assets like a **Washing Machine**, **Plant Machinery**, **HVAC**, or **Lab Equipment**. Each type follows the same pipeline while adjusting schedule and billing rules:

| Service Type | Real-World Example | PR / PO Basis (No Qty Field) | GRN / QC | Billing & Match Behaviour |
| :--- | :--- | :--- | :---: | :--- |
| **1. One-Time Service** | Washing machine motor/drain pump repair | Scope + Service Fee (₹) | **Skipped (No GRN)** | Single Vendor Bill matched directly against Service PO Fee (`Service PO Matched`), closing the PO |
| **2. AMC (Annual Maintenance Contract)** | 12-month Comprehensive AMC for Washing Machines (Quarterly visits + breakdown calls) | Contract Dates + Visit Frequency + Annual Fee (₹) | **Skipped (No GRN)** | Periodic bills (e.g. Q1 ₹2,200 of ₹8,800) posted directly against Service PO balance (`partially_billed` until 100% billed) |
| **3. Rate Contract / Per-Visit** | On-call technician visit at pre-agreed rate | Validity Period + Fee (₹) | **Skipped (No GRN)** | Periodic Vendor Bills matched against Service PO balance |
| **4. Installation / Calibration** | New machine installation or annual lab calibration | Scope + Service Fee (₹) | **Skipped (No GRN)** | Completion/Milestone Vendor Bill matched directly against Service PO with Job Sheet / Certificate ref |

---

## 4. Material Purchase Flow vs. Service Purchase Flow

| Pipeline Stage | Material (Goods) Purchase Flow | Service Purchase Flow | Key Difference |
| :--- | :--- | :--- | :--- |
| **0. Masters** | `Material Master` (HSN, Stockable) + `Vendor Master` | `Service Master` (`SRV-XXX`, **SAC Code**, Service Type, Expense Head) + **Company Assets** (`AST-XXX`) | Services have `track_inventory = false` and use SAC codes. |
| **1. Requisition** | `Goods / Material PR` (requires Requested Qty) | `Service PR` (`pr_category = 'service'`, **no Requested Qty**) | Captures **Service Type** (`One-Time`, `AMC`, etc.), **Asset**, **AMC Dates**, **Visit Frequency**, **Spares Included** — no meaningless quantity field. |
| **2. PR Approval** | `PR Approvals` | `PR Approvals` | Same approval queue with `SERVICE PR` badge and AMC/asset details. |
| **3. RFQ & Comparison** | `RFQ & Quote Comparison` | `Service RFQ & Quote Comparison` | Compares Service Fee, GST %, **Spares Included**, **SLA (Hrs)**, **Warranty (d)**, and **Billing Schedule**. |
| **4. Master Gate** | `PROV-XXXX` & `UVND-XXXX` | `PSRV-XXXX` & `UVND-XXXX` | Unlisted services (`PSRV-XXXX`) must be promoted before Service PO issuance. |
| **5. Order & Approval** | `Purchase Order` + `PO Approvals` | `Service Order (Service PO)` + `PO Approvals` | Stores `po_category: 'service'`, SAC, CGST/SGST vs. IGST, AMC Dates, and Billing Schedule. |
| **6. GRN** | **Required** (`GRN Master` + Internal Batch) | **NOT Used (Skipped)** | Service POs are **excluded** from GRN Master and `createGrn()` blocks them. |
| **7. QC & Stock** | **Required** (`QC Inspection` → `Stock Book`) | **NOT Used (Skipped)** | Services never enter warehouse batches or `Stock Book`. |
| **8. Vendor Billing** | **3-Way Match** (`PO ↔ GRN QC ↔ Invoice`) | **Direct Service PO Billing** (`Service PO ↔ Invoice — No GRN`) | Accounts matches **Billing Amount (₹)** directly against Approved Service PO Balance (capturing Job Sheet #, Technician, Visit #, Sign-Off). |

---

## 5. Service Order & Billing Lifecycle (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> Draft_SR: Dept Requester creates Service PR
    Draft_SR --> Pending_Approval: Submit Service PR
    Pending_Approval --> Rejected_SR: Approver rejects
    Rejected_SR --> Pending_Approval: Requester revises & resubmits
    Pending_Approval --> Approved_SR: Approver approves

    Approved_SR --> RFQ_Open: Purchase Manager floats Service RFQ
    RFQ_Open --> RFQ_Compared: Quotes entered (Fee, SLA, Spares, GST)
    RFQ_Compared --> RFQ_Awarded: Winner selected (L1 or justified)

    RFQ_Awarded --> PO_Pending: Master Gate passed -> Create Service PO
    Approved_SR --> PO_Pending: Emergency Direct Service PO

    PO_Pending --> PO_Approved: PO Approver approves Service PO
    PO_Approved --> Partially_Billed: AMC / Partial Visit Invoice posted (No GRN)
    Partially_Billed --> Partially_Billed: Next periodic / visit invoice posted
    Partially_Billed --> Closed: All contracted qty / visits billed
    PO_Approved --> Closed: One-Time 100% Invoice posted (No GRN)
```

---

## 6. Cross-Role Sequence Diagram (Washing Machine Repair & AMC)

```mermaid
sequenceDiagram
    autonumber
    actor REQ as Dept Requester (Admin & Facilities)
    actor APP as PO / PR Approver
    actor PM as Purchase Manager
    actor MDA as Master Data Admin
    actor VND as Service Vendor
    actor ACC as Accounts / Purchase

    REQ->>APP: Raise Service PR (Washing Machine Repair / AMC, Asset #AST-WM-01)
    APP-->>PM: Approve Service PR
    PM->>VND: Float Service RFQ (to >= 2 Vendors; quick-add UVND if needed)
    VND-->>PM: Submit Quote (Service Fee, GST %, Spares Included, SLA)
    PM->>PM: Compare Matrix (L1 calculated) & Award Vendor

    opt Provisional Service (PSRV) or Unlisted Vendor (UVND)
        PM->>MDA: Pending in Master Promotion Queue
        MDA-->>PM: Promote to SRV-XXX / VND-XXX (Verify SAC, GSTIN, Bank KYC)
    end

    PM->>APP: Create Service PO (SAC, CGST/SGST or IGST, AMC Dates & Billing Schedule)
    APP-->>VND: Approve & Issue Service PO
    Note over VND,ACC: Service POs skip GRN & QC (only Material POs use GRN)
    VND->>REQ: Perform Repair / AMC Visit & submit Job Sheet + Invoice
    REQ-->>ACC: Confirm Service Completed / Sign-Off Name
    ACC->>ACC: Post Direct Service Invoice against Service PO (No GRN) -> "Service PO Matched"
```

---

## 7. Role-Based Access Control (RBAC) Matrix

Mapped to `ROLES` in `src/data/seedData.js`:

| Action | `Dept Requester` | `PO / PR Approver` | `Purchase Manager` | `Master Data Admin` | `Store & QC Keeper` | `Admin` |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| Manage Service Master (`SRV-XXX`) & Assets (`AST-XXX`) | View | View | View | **Allowed** | View | **Allowed** |
| Create / Edit Service PR (`One-Time` / `AMC`) | **Allowed** | View | View | Denied | Denied | **Allowed** |
| Approve / Reject Service PR | Denied | **Allowed** | Denied | Denied | Denied | **Allowed** |
| Float Service RFQ, Compare & Award Vendor | Denied | View | **Allowed** | Denied | Denied | **Allowed** |
| Promote `PSRV-XXXX` & `UVND-XXXX` to Masters | Denied | Backup Escalation | Denied (SoD) | **Allowed** | Denied | **Allowed** |
| Create / Revise Service PO | Denied | View | **Allowed** | Denied | Denied | **Allowed** |
| Approve / Reject Service PO | Denied | **Allowed** | Denied | Denied | Denied | **Allowed** |
| GRN Master & QC Inspection | N/A (Materials Only) | N/A | N/A | N/A | **Materials Only** | **Materials Only** |
| Bill Service PO Directly (No GRN) | Sign-Off Name | View | **Allowed** | Denied | Denied | **Allowed** |

---

## 8. User Stories & Acceptance Criteria

### Epic 1: Service Master & Asset Setup

#### US-01: Maintain Service Master Catalog
> **As a** Master Data Admin,
> **I want** to create and maintain services in a Service Master (with Service Code `SRV-XXX`, SAC Code, Default Service Type, GST %, and Expense Head),
> **So that** departments can request standard repair and maintenance services consistently without affecting physical inventory.

**Acceptance Criteria:**
1. Service Master captures `service_code`, `service_name`, `service_type` (`One-Time`, `AMC`, `Rate Contract`, `Installation / Calibration`), `sac_code`, `gst_percent`, `default_rate`, `visit_frequency`, `expense_head`, and `active` (no physical unit or quantity fields).
2. Services are non-inventory and never appear in `Stock Status` or `Stock Book`.
3. Deleting a service linked to any PR or Service PO is blocked.

#### US-02: Link Company Assets / Equipment to Service Requests
> **As a** Dept Requester,
> **I want** to register and tag a company asset (e.g., *Industrial Washing Machine — AST-WM-01*) on a Service Requisition,
> **So that** approvers, buyers, and accounts know which equipment is being repaired or covered under AMC.

**Acceptance Criteria:**
1. Company Assets registry stores `asset_code`, `asset_name`, `department`, `location`, and `serial_no`.
2. Tagged asset details propagate automatically from Service PR → Service RFQ → Service PO → Direct Service Billing.

---

### Epic 2: Service Requisition & Approval

#### US-03: Raise a One-Time Repair Service Requisition
> **As a** Dept Requester,
> **I want** to raise a Service Requisition for a one-time breakdown or repair (e.g., *Washing machine drain pump repair*),
> **So that** Purchase can obtain quotes and issue an authorized Service Order.

**Acceptance Criteria:**
1. Requisition form provides a `Goods / Material PR` vs. `Service PR` toggle.
2. Service PR supports `Catalog Service (SRV-XXX)`, `Unlisted Service (PSRV-XXXX)`, and `One-Time Ad-hoc Expense`.
3. Submitting sets status to `pending` and routes to `PR Approvals`.

#### US-04: Raise an AMC (Annual Maintenance Contract) Requisition
> **As a** Dept Requester,
> **I want** to raise a Service Requisition for an AMC (e.g., *12-month Comprehensive AMC for Washing Machines with 4 quarterly visits*),
> **So that** preventive maintenance and breakdown coverage are approved upfront.

**Acceptance Criteria:**
1. Selecting `Service Type = AMC` reveals `Contract Start Date`, `Contract End Date`, `Visit Frequency`, and `Comprehensive (Spares Included)`.
2. Validation blocks submission if `Contract End Date <= Contract Start Date`.

#### US-05: Approve or Reject Service Requisitions
> **As a** PO / PR Approver,
> **I want** to review and approve/reject Service Requisitions with clear visibility into Service Type, Asset, and AMC Dates,
> **So that** unauthorized maintenance expenses are prevented.

**Acceptance Criteria:**
1. `PR Approvals` displays a `SERVICE` badge alongside asset name and AMC contract duration.
2. Approved Service PRs become available in `RFQ & Quote Comparison` and `Create Purchase Order`.

---

### Epic 3: Service RFQ, Comparison & Vendor Award

#### US-06: Float Service RFQ & Compare Quotes (Fee, Spares & SLA)
> **As a** Purchase Manager,
> **I want** to float a Service RFQ to at least 2 vendors and compare fees, spares coverage, SLA, and billing schedules side-by-side,
> **So that** I can award the best-value service provider.

**Acceptance Criteria:**
1. Minimum 2 vendors enforced (including quick-adding unlisted `UVND-XXXX` vendors).
2. Matrix captures `Rate`, `Discount %`, `GST %`, `Spares Included`, `SLA (Hrs)`, `Warranty (d)`, and `Billing Schedule`, auto-computing `L1`.

---

### Epic 4: Master Gate & Service Order (Service PO)

#### US-07: Enforce Pre-PO Master Promotion Gate for Unlisted Services
> **As a** Master Data Admin,
> **I want** unlisted services (`PSRV-XXXX`) and provisional vendors (`UVND-XXXX`) to be promoted before Service PO issuance,
> **So that** SAC codes, GSTINs, and bank KYC are verified before contracting.

**Acceptance Criteria:**
1. Service PO conversion/saving is blocked while any line has an unpromoted `PSRV-XXXX`.
2. Promoting in `Provisional Promotion Queue` (or inline modal) assigns `SRV-XXX`, backfills PR/RFQ/PO, and unlocks PO creation.

#### US-08: Issue & Approve Service PO (Competitive or Direct Emergency)
> **As a** Purchase Manager / PO Approver,
> **I want** to issue a Service PO (or Direct Service PO for urgent breakdowns) with automatic GST split and contract terms,
> **So that** the vendor is authorized to execute the service.

**Acceptance Criteria:**
1. Automatically splits `CGST + SGST` (Intra-State) or `IGST` (Inter-State).
2. Retains `po_category: 'service'`, AMC start/end dates, billing schedule, SAC, and asset info.

---

### Epic 5: Strict Separation from GRN & Direct Service PO Billing

#### US-09: Exclude Service POs from Material GRN & QC
> **As a** Store & QC Keeper,
> **I want** only Material Purchase Orders to appear in GRN Master and QC Inspection,
> **So that** services never go through physical goods receiving, batch numbering, or warehouse stock ledgers.

**Acceptance Criteria:**
1. `getReceivablePOs()` and `CreateGrnPage` strictly exclude `po_category === 'service'` POs.
2. `createGrn()` rejects any attempt to post a GRN against a Service PO.
3. On `PurchaseOrderListPage`, Approved Service POs show **`Bill Service PO`** (routing directly to `/stock/invoices?poId=...`) instead of **`Receive GRN`**.

#### US-10: Bill One-Time & AMC Service POs Directly (No GRN)
> **As an** Accounts / Purchase Executive,
> **I want** to verify and post vendor service invoices directly against Approved Service POs without a GRN,
> **So that** One-Time repairs and periodic AMC visits (e.g., Visit 1–4) are matched accurately against PO rates and pending quantities.

**Acceptance Criteria:**
1. `Vendor Bills` provides a dedicated **Service PO Billing — No GRN** mode alongside **Goods 3-Way Match via GRN**.
2. Form captures `Vendor Invoice No.`, `Invoice Date`, `Service Completion Date`, `Technician`, `Job Sheet / Report No.`, `AMC Visit / Milestone`, `Verified / Signed Off By`, and `Billing Amount (₹)` (no quantity field).
3. Matches `Billing Amount (₹)` ≤ Service PO pending balance (`Service PO Matched` vs. `Variance Flagged`).
4. Billing ₹2,200 of an ₹8,800 AMC moves the Service PO to `partially_billed` (leaving ₹6,600 pending); billing 100% moves it to `closed`.
5. Supports linking a logged `SLOG-YYYY-XXXX` entry to auto-populate technician, job sheet, sign-off, and extra chargeable spares.

---

### Epic 6: Service Execution Log, Spare Parts Replaced & Service Reports

#### US-11: Log Service Execution, AMC Visits & Spare Parts Replaced
> **As a** Dept Requester / Maintenance Coordinator,
> **I want** to record each completed One-Time repair or AMC visit (including whether any spare parts were changed and their source/warranty),
> **So that** machine maintenance history, AMC schedules, and extra spare charges are tracked without using Material GRN.

**Acceptance Criteria:**
1. `Service Log & AMC Visits` lists Approved Service POs and auto-generates expected AMC preventive visit slots (`Visit Q1..Q4` / `M1..M12`) alongside Breakdown Call logging.
2. Includes `Any Spare Parts Changed? (Yes / No)` with per-part rows supporting `Vendor Supplied (Included)`, `Vendor Supplied (Extra Chargeable)`, and `Issued from Company Store` (which deducts from the selected active batch and logs an `OUT` row in `Stock Book`).
3. Tracks part warranty months/expiry and links seamlessly to `Vendor Bills`.

#### US-12: View Service Reports (AMC, One-Time & Asset Spare History)
> **As a** Purchase Manager / Admin,
> **I want** dedicated Service Reports covering One-Time repairs, AMC visit progress/renewals, and asset-wise replaced spare parts,
> **So that** I can monitor vendor SLA, catch expiring AMCs early, and audit total maintenance spend per machine.

**Acceptance Criteria:**
1. `Service Reports` provides KPIs and 4 views: `Service Register (All)` (filterable by `Service Type` and `Parts Changed Only`), `AMC Tracker` (days remaining, 30-day expiry warning, visit progress, 1-click `Renew`), `One-Time & Turnaround`, and `Asset & Spare Parts History`.
