# Vendor Master & RFQ / Vendor Quotation Comparison — System Flow & Limited-Access Scenario Solution

## 1. Executive Summary

In **SPIND ERP (`SPIND-Purchase`)**, procurement follows a structured pipeline:

`PR → PR Approval → Quotation (RFQ & Comparison) → Master Promotion Gate → Purchase Order (PO) → PO Approval → GRN → QC → Stock & 3-Way Match`

Within this pipeline, the **Vendor Master** module acts as the central source of supplier identity, tax jurisdiction (Intra-State CGST/SGST vs. Inter-State IGST), and commercial defaults, while the **RFQ & Vendor Quotation Comparison** module handles competitive bidding, landed-cost evaluation, L1 (lowest bidder) identification, and quotation award prior to Purchase Order generation.

This document provides:
1. **As-Is Architecture & Flow** of the **Vendor Master** and **RFQ & Vendor Quotation Comparison** modules based on the codebase.
2. **Vendor Reflection Mechanics** explaining how all vendors from Vendor Master appear, snapshot, and synchronize across RFQ creation, comparison matrices, and PO conversion.
3. **Limited-Access Scenario Analysis & Solution Architecture** addressing what happens when **Person A** (Vendor Master access only, currently unavailable) and **Person B** (RFQ & Quotation Comparison access only) encounter an additional unregistered vendor interested in submitting a quotation.

---

## 2. Vendor Master Module — Architecture & Operational Flow

### 2.1 Codebase Components
- **UI Page**: `src/pages/masters/VendorMasterPage.jsx` (Route: `/masters/vendors`)
- **Repository Layer**: `saveVendor()` and `deleteVendor()` in `src/services/repositories/masterRepo.js`
- **State & Storage**: `db.vendors` stored in `localStorage` (`spind_purchase_erp_v2`) via `src/services/storage/db.js` and broadcast reactively via `src/context/ErpContext.jsx`

### 2.2 Vendor Master Data Model

| Field | Type / Default | Purpose & Downstream Impact |
| :--- | :--- | :--- |
| `id` | `Number` (Auto) | Primary key referenced as `vendor_id` in RFQs, POs, and GRNs |
| `vendor_code` | `String` (`VND-001`) | Unique uppercase identifier; auto-suggested sequentially on creation |
| `vendor_name` | `String` (Required) | Official supplier name displayed in RFQ checklists, quote columns, POs, and bills |
| `gst_no` | `String` | 15-character GSTIN copied onto POs and GRNs for tax compliance |
| `pan_no` | `String` | Supplier Permanent Account Number for statutory & TDS verification |
| `state` & `state_code` | `'Gujarat'` / `'24'` | Compared against `settings.organization.state_code` (`24`) during PO creation to auto-split **CGST + SGST** (Intra-State) vs. **IGST** (Inter-State) |
| `contact_name`, `contact_phone`, `contact_email` | `String` | Supplier communication details for floating RFQs and order follow-ups |
| `address` | `String` | Billing/dispatch address populated into PO and GRN headers |
| `payment_terms` | `'Net 30 Days'` | Default payment terms snapshotted into RFQ quotes and inherited by POs |
| `lead_time_days` | `Number` (`5`) | Default delivery days snapshotted into RFQ vendor quote columns |
| `vendor_status` | `'Approved'` \| `'Not Approved'` | Governance status badge in Vendor Master (`Approved` vs. `Not Approved`) |
| `bank_name`, `bank_account_number`, `bank_ifsc` | `String` | Financial payout fields persisted in `masterRepo.js` schema |
| `active` | `Boolean` (`true`) | Soft-activation flag in the repository record |

### 2.3 Vendor Master Lifecycle Flow
1. **Create Vendor**:
   - User clicks **Add Vendor** on `/masters/vendors`.
   - UI pre-fills `vendor_code` using `VND-${String((db.vendors.length || 0) + 1).padStart(3, '0')}`, `state = 'Gujarat'`, `state_code = '24'`, `payment_terms = 'Net 30 Days'`, and `vendor_status = 'Approved'`.
   - On save, `saveVendor(form, null)` validates mandatory `vendor_code` and `vendor_name`, checks case-insensitive uniqueness of `vendor_code`, assigns `nextId(db.vendors)`, prepends the record via `db.vendors.unshift(created)`, logs the audit entry, and triggers `subscribeDb()` listeners.
2. **Edit Vendor**:
   - Clicking the edit icon loads the vendor into the modal (`editId = v.id`) and updates `db.vendors[idx]` in place.
3. **Delete Vendor (Referential Integrity Check)**:
   - `deleteVendor(id)` checks `db.purchase_orders.some(po => po.vendor_id === numId)`.
   - If any Purchase Order references the vendor, deletion is blocked with: `"Cannot delete vendor with existing Purchase Orders."`

---

## 3. RFQ & Vendor Quotation Comparison Module — End-to-End Flow

### 3.1 Codebase Components
- **UI Page**: `src/pages/purchase/RfqPage.jsx` (Route: `/purchase/rfq`)
- **Repository Layer**: `getAllRfqs()`, `createRfqFromPr()`, `updateRfqQuotes()`, `awardRfqVendor()` in `src/services/repositories/rfqRepo.js`
- **Upstream Dependency**: `getConvertiblePRs()` in `src/services/repositories/prRepo.js`
- **Downstream Handoff**: `src/pages/purchase/CreatePurchaseOrderPage.jsx` (`/purchase/orders/new?rfqId=...`)

### 3.2 Step-by-Step Operational Flow

1. **Pull Eligible Approved PRs**:
   - Only Purchase Requisitions with `status` in `['approved', 'partially_ordered']` and at least one line item having `remaining_qty = requested_qty - ordered_qty > 0` appear in **Approved PRs Ready for Quotation**.
   - Note: Requisitioners do **not** choose final vendors or prices at the PR stage; PRs capture product (Catalog, `PROV-XXXX` Provisional Stockable, or Non-Stock Expense), quantity, and requirement reason.
2. **Select Vendors & Float RFQ (`status: 'open'`)**:
   - The buyer selects an Approved PR, checks **at least 2 vendors** from the Vendor Master checklist, optionally sets a **Quote Due Date** and **Remarks**, and clicks **Float RFQ**.
   - `createRfqFromPr()` enforces the minimum 2-vendor rule (`Select at least 2 vendors for an RFQ comparison`), mints document number `RFQ-YYYY-XXXX`, extracts all open PR lines into `rfq.lines[]`, and initializes one quote object per selected vendor inside `rfq.quotes[]`.
3. **Enter Quotations & Compare in Matrix (`status: 'compared'`)**:
   - Selecting an RFQ renders the **Quote Comparison Matrix**, placing PR line items on rows and participating vendors on side-by-side columns.
   - For each vendor and line item, the buyer enters:
     - **Rate (₹)** (pre-seeded from `estimated_rate` if available, else `0`)
     - **Discount %** (`discount_percent`)
     - **GST %** (`gst_percent`, pre-seeded from material GST % or `18%`)
   - **Total Landed Cost Calculation (`calcQuoteGrandTotal`)**:
     $$\text{Base} = \text{Qty} \times \text{Rate}$$
     $$\text{Taxable} = \text{Base} - \left(\text{Base} \times \frac{\text{Disc\%}}{100}\right)$$
     $$\text{Line Total} = \text{Taxable} + \left(\text{Taxable} \times \frac{\text{GST\%}}{100}\right)$$
     $$\text{Vendor Grand Total} = \sum \text{Line Total} + \text{Freight}$$
   - **Automatic L1 Identification**: The system dynamically computes `l1VendorId` as the vendor with the **lowest positive Grand Total (`> 0`)** and highlights their column header with an emerald **`L1`** trophy badge.
   - Clicking **Save Quotes** persists `quotesDraft` via `updateRfqQuotes()` and transitions the RFQ status from `'open'` to `'compared'`.
4. **Award Quotation (`status: 'awarded'`)**:
   - Clicking **Award Vendor** under any vendor column saves current draft rates, marks `is_awarded = true` exclusively on the chosen vendor (`false` on all others), and transitions RFQ status to `'awarded'`. (While L1 is highlighted, the buyer can award a non-L1 vendor when lead time or quality justifies it.)
5. **Pre-PO Material Gate & PO Conversion (`status: 'closed'`)**:
   - Once `'awarded'`, the **Convert Awarded RFQ → PO** button appears in the matrix header.
   - If any line item is an unpromoted unlisted material (`item_mode === 'provisional_stock' && !material_id`), conversion is disabled until promoted via **Add to Material Master** (`PromoteMaterialModal`).
   - Clicking **Convert Awarded RFQ → PO** navigates to `/purchase/orders/new?rfqId=<id>`, automatically loading the winning vendor, tax regime (CGST/SGST vs. IGST), payment terms, and quoted line rates. Saving the PO automatically transitions the source RFQ status to `'closed'`.

---

## 4. How RFQ & Vendor Quotation Comparison Reflects All Vendors

Vendor data flows between **Vendor Master** and **RFQ & Vendor Quotation Comparison** through a **Two-Phase Reflection Mechanism**: **Live Reactive Binding** before floating an RFQ, followed by **Point-in-Time Snapshotting + Foreign-Key Resolution** after floating.

```mermaid
flowchart TD
    subgraph VM["1. Vendor Master (/masters/vendors)"]
        VSave["saveVendor() / deleteVendor()"] --> VStore[("db.vendors in localStorage")]
    end

    VStore -->|"subscribeDb() live broadcast"| Ctx["ErpContext (useErp -> db.vendors)"]

    subgraph RFQ_Pre["2. RFQ Creation Panel (Live Reflection)"]
        Ctx -->|"Direct map over (db.vendors || [])"| Checklist["Select Vendors Checklist (Min 2 Required)"]
        Checklist -->|"New vendors appear immediately at top (unshift)"| FloatBtn["Click Float RFQ (createRfqFromPr)"]
    end

    subgraph RFQ_Post["3. Active RFQ & Comparison Matrix (Snapshot Reflection)"]
        FloatBtn -->|"Copies id, vendor_name, lead_time_days, payment_terms"| QuotesArr[("rfq.quotes[] Snapshot")]
        QuotesArr --> Matrix["Side-by-Side Vendor Columns & L1 Trophy Calculation"]
        Matrix --> AwardBtn["Award Vendor (sets q.is_awarded = true)"]
    end

    subgraph PO_Gen["4. PO Conversion (Hybrid Snapshot + Live Master Lookup)"]
        AwardBtn --> ConvertPO["Convert Awarded RFQ -> PO (?rfqId=...)"]
        QuotesArr -->|"Provides winner vendor_id, payment_terms & quoted line rates"| ConvertPO
        VStore -->|"Live lookup by vendor_id for gst_no, address & state_code"| TaxSplit["Auto Tax Split: Intra-State (CGST+SGST) vs Inter-State (IGST)"]
        ConvertPO --> TaxSplit
    end
```

### 4.1 Detailed Reflection Rules & Current Architectural Observations

| Lifecycle Stage | How Vendors Are Reflected | Codebase Behavior & Key Nuances |
| :--- | :--- | :--- |
| **1. Before Floating RFQ** (`RfqPage.jsx` Vendor Selector) | **100% Live Reactive Reflection** from `db.vendors` | Reads `(db.vendors \|\| []).map(...)` via `useErp()`. Because `saveVendor()` uses `unshift()`, any newly added vendor appears immediately at the **top** of the RFQ vendor checklist without page reload. |
| **2. Status / Active Filtering** (`vendor_status` & `active`) | **Currently Unfiltered** (All vendors shown) | *Observation*: `RfqPage.jsx` currently maps over `db.vendors` without filtering out `vendor_status === 'Not Approved'` or `active === false`. Even unapproved vendors currently appear in the checklist without a warning badge. |
| **3. Inside Floated RFQs** (`rfq.quotes[]` Matrix) | **Isolated Snapshot Reflection** | At float time, `createRfqFromPr()` snapshots `vendor_id`, `vendor_name`, `delivery_days` (`lead_time_days`), and `payment_terms` into `rfq.quotes[]`. Adding a new vendor to Vendor Master **after** an RFQ is floated does **not** retroactively add them to existing open RFQs, and there is currently no button to append an extra vendor column to an already-floated RFQ. |
| **4. Vendor Edits / Deletions After RFQ Float** | **Historical Name Preserved; Live Tax Fields Re-queried at PO** | Renaming a vendor in Vendor Master leaves historical `rfq.quotes[].vendor_name` untouched. However, when converting an Awarded RFQ to a PO, `CreatePurchaseOrderPage.jsx` re-queries `db.vendors.find(x => x.id === winner.vendor_id)` to pull live `gst_no`, `address`, `state`, and `state_code`. *(Gap: `deleteVendor()` checks `db.purchase_orders` but not `db.rfqs`, so deleting a vendor tied to an open RFQ should also be blocked.)* |

---

## 5. Scenario Analysis: Limited Access Users (Person A & Person B)

### 5.1 Scenario Definition
- **Person A (`Master Data Admin`)**:
  - **Access**: Vendor Master (`/masters/vendors`) and Master Promotion Queue.
  - **Restriction**: Cannot float RFQs, enter vendor quotes, or award quotations.
  - **Current Availability**: **Unavailable** (on leave, out of office, off-shift, or occupied during an urgent procurement window).
- **Person B (`Purchase Executive / Buyer`)**:
  - **Access**: RFQ & Vendor Quotation Comparison (`/purchase/rfq`) and Purchase Order drafting (`/purchase/orders`).
  - **Restriction**: **No access to Vendor Master** (enforced for **Segregation of Duties (SoD)** so buyers cannot unilaterally create permanent approved vendors with unverified bank accounts or invalid GST details).
- **Trigger Event**:
  - An additional unregistered supplier (**Vendor X**) is interested in submitting a quotation for an Approved PR, **Person B** cannot add Vendor X through Vendor Master, and **Person A** is not available.

### 5.2 Why Current Rigid Access Causes an Operational Deadlock
1. **Pre-Float Deadlock**: If only **1** registered vendor currently supplies the required item, Person B is completely blocked from floating the RFQ because `createRfqFromPr()` requires **minimum 2 vendors**, and Vendor X does not exist in `db.vendors`.
2. **Mid-RFQ Deadlock**: If Person B already floated the RFQ to 2 existing vendors and Vendor X expresses interest before the quote due date, Person B neither has permission to add Vendor X to `db.vendors` nor a button in `RfqPage.jsx` to append a 3rd bidder to the open RFQ.
3. **Why Naive Workarounds Fail**:
   - *Waiting for Person A*: Stalls urgent plant requisitions and misses competitive lower bids (L1 savings).
   - *Comparing Vendor X offline (Email/Excel)*: Destroys ERP auditability and bypasses system L1 calculation.
   - *Granting Person B full Vendor Master access*: Violates Segregation of Duties (SoD), creating phantom-vendor and payout-fraud risks.

---

## 6. Recommended Solution: Provisional RFQ Vendor Flow with Pre-PO Compliance Gate

### 6.1 Architectural Principle (Consistent with SPIND's `PROV-XXXX` Material Pattern)
SPIND ERP **already** solves this exact cross-role bottleneck for unlisted materials using **Provisional Stockable Items (`PROV-XXXX`)** + the **Pre-PO Material Master Promotion Gate** (`ProvisionalQueuePage.jsx` & `PromoteMaterialModal.jsx`).

We apply the **exact same gated lifecycle pattern to Vendors**:
- Separate **"Permission to Invite & Compare a Bidder (`Provisional Vendor`)"** from **"Permission to Approve Permanent Master & Payout KYC (`Approved Vendor`)"**.
- **Person B** is empowered to create a lightweight **`Provisional (RFQ Only)`** vendor (`PVND-XXXX`) directly inside the RFQ screen and append them to new or open RFQs **immediately without Person A**.
- **Financial & Tax Governance** is enforced downstream at the **Pre-PO Conversion Gate** (and backed by a **Delegated Checker / PO Approver Escalation** if Person A is still absent when an urgent PO must be issued).

### 6.2 End-to-End Solution Flowchart

```mermaid
flowchart TD
    Start(["Approved PR Ready for Quotation — Vendor X Wants to Quote"]) --> CheckUnavailable{"Is Person A (Vendor Master) Available?"}

    CheckUnavailable -->|"Yes (Normal Day)"| NormalAdd["Person A adds Vendor X in Vendor Master as Approved (VND-XXX)"]
    NormalAdd --> FloatOrAppend

    CheckUnavailable -->|"No (Person A Unavailable)"| QuickAdd["Person B clicks '+ Add Provisional Vendor' directly inside RFQ Module"]

    subgraph PersonB_Action["Self-Service in RFQ Module (Person B - Limited Access)"]
        QuickAdd --> DupCheck{"Automatic Duplicate Check (GSTIN / Phone / Fuzzy Name)"}
        DupCheck -->|"Matches Existing Vendor"| UseExisting["Select Existing Registered Vendor"]
        DupCheck -->|"New Supplier"| MintProv["System creates Provisional Vendor: PVND-XXXX | Status: 'Provisional (RFQ Only)'"]
        MintProv --> QueueNotify["Auto-queued in Vendor KYC Promotion Queue + Audit Log recorded"]
    end

    UseExisting --> FloatOrAppend
    QueueNotify --> FloatOrAppend{"Is RFQ New or Already Floated?"}

    FloatOrAppend -->|"New RFQ"| NewRfq["Person B selects PVND-XXXX + Existing Vendor(s) & clicks 'Float RFQ'"]
    FloatOrAppend -->|"Existing Open / Compared RFQ"| AppendRfq["Person B clicks '+ Add Bidder to Open RFQ' -> appends PVND-XXXX column"]

    NewRfq --> Compare["Person B enters all Vendor Quotes -> System computes Landed Cost & Badges L1"]
    AppendRfq --> Compare

    Compare --> AwardDecision{"Does Provisional Vendor (PVND-XXXX) Win Award?"}

    AwardDecision -->|"No (Existing Approved Vendor Wins)"| FastTrackPO["Zero Bottleneck: Person B awards Approved Vendor & converts RFQ -> PO immediately"]
    FastTrackPO --> AsyncReview["Person A reviews PVND-XXXX asynchronously upon return (Promote for future or Archive)"]

    AwardDecision -->|"Yes (PVND-XXXX Awarded L1)"| PrePoGate["PRE-PO VENDOR COMPLIANCE GATE: 'Convert RFQ -> PO' locked until PVND-XXXX is KYC-Verified"]

    PrePoGate --> PersonABack{"Is Person A Back Before PO Release?"}

    PersonABack -->|"Yes"| PersonAPromote["Person A verifies GSTIN, PAN, State Code & Bank in Promotion Queue -> Promotes PVND-XXXX to VND-XXX ('Approved')"]
    PersonAPromote --> Backfill["System retroactively links VND-XXX to Awarded RFQ & unlocks PO conversion"]
    Backfill --> IssuePO(["Person B converts Awarded RFQ -> Purchase Order"])

    PersonABack -->|"No (Urgent PO Cannot Wait)"| Escalate["Person B clicks 'Escalate Urgent Vendor Approval' to Backup Checker (PO Approver / Plant Head)"]
    Escalate --> CheckerVerify["PO Approver (Independent Checker) verifies GSTIN & State Code"]
    CheckerVerify --> CondApprove["Grants 'One-Time PO Approved (Payment Hold)' or Full Promotion"]
    CondApprove --> IssuePOUrgent["Person B generates Urgent PO & Store can receive GRN"]
    IssuePOUrgent --> PayoutGate(["3-Way Match / Vendor Payout remains gated until Person A verifies Bank & IFSC upon return"])
```

### 6.3 Cross-Role Interaction Sequence Diagram

```mermaid
sequenceDiagram
    autonumber
    actor VX as Vendor X (Interested Bidder)
    actor PB as Person B (RFQ & Quote Buyer)
    participant ERP as SPIND ERP (RFQ & Master Engine)
    actor APP as Backup Checker (PO Approver / Admin)
    actor PA as Person A (Vendor Master Admin)

    VX->>PB: Expresses interest in quoting on Approved PR
    Note over PB,PA: Person A is unavailable; Person B has no Vendor Master access
    PB->>ERP: Click "+ Add Provisional Vendor" inside RFQ screen
    ERP->>ERP: Run duplicate check (Name / Phone / GSTIN)
    ERP-->>PB: Mint PVND-0001 (Status: "Provisional - RFQ Only") & queue KYC task
    PB->>ERP: Float new RFQ (or "+ Add Bidder to Open RFQ") including PVND-0001
    VX->>PB: Submits price quotation, lead time & GST %
    PB->>ERP: Enter quotes in Comparison Matrix & save
    ERP-->>PB: Calculate Total Landed Cost & highlight L1 bidder

    alt Existing Approved Vendor wins L1
        PB->>ERP: Award Approved Vendor (VND-002) & Convert RFQ -> PO
        ERP-->>PB: PO generated immediately (PVND-0001 bid kept in RFQ audit history)
        PA->>ERP: (Later on return) Review PVND-0001 in queue -> Promote or Archive
    else Provisional Vendor (PVND-0001) wins L1
        PB->>ERP: Click "Award Vendor" on PVND-0001
        ERP-->>PB: RFQ marked "Awarded", Pre-PO Vendor Gate blocks PO release
        alt Person A returns in time
            PA->>ERP: Open Vendor Promotion Queue -> Verify GSTIN, PAN, State Code, Bank
            PA->>ERP: Promote PVND-0001 -> Official VND-004 ("Approved")
            ERP-->>PB: Backfill RFQ vendor link & unlock "Convert Awarded RFQ -> PO"
            PB->>ERP: Convert Awarded RFQ -> PO
        else Urgent PO & Person A still unavailable
            PB->>ERP: Trigger "Urgent Vendor Escalation"
            ERP->>APP: Notify PO Approver / Plant Head (Independent Maker-Checker)
            APP->>ERP: Verify GSTIN + State Code -> Grant "One-Time PO Approved (Payment Hold)"
            ERP-->>PB: Unlock PO generation for this RFQ
            PB->>ERP: Convert Awarded RFQ -> PO (Material dispatch proceeds)
            PA->>ERP: (Upon return) Complete Bank/IFSC KYC to lift Payment Hold before Bill Payout
        end
    end
```

---

## 7. Detailed Governance, Status Lifecycle & Implementation Specification

### 7.1 Vendor Status Lifecycle (`stateDiagram-v2`)

```mermaid
stateDiagram-v2
    [*] --> Provisional_RFQ_Only: Created by Person B in RFQ (PVND-XXXX)
    [*] --> Approved: Created directly by Person A in Vendor Master (VND-XXX)

    Provisional_RFQ_Only --> Approved: Person A verifies full KYC & promotes to VND-XXX
    Provisional_RFQ_Only --> Mapped_Existing: Person A merges duplicate into existing VND-XXX
    Provisional_RFQ_Only --> OneTime_PO_PaymentHold: Emergency approval by PO Approver (GST verified, Bank pending)
    Provisional_RFQ_Only --> Not_Approved: Rejected / Archived during KYC review

    OneTime_PO_PaymentHold --> Approved: Person A completes Bank/PAN KYC upon return
```

### 7.2 Role-Based Access Control (RBAC) Matrix for This Solution

| System Action | Person A (`Master Admin`) | Person B (`RFQ / Purchase`) | Backup Checker (`PO Approver` / `Admin`) |
| :--- | :---: | :---: | :---: |
| Create / Edit Full Approved Vendor (`VND-XXX`) | **Allowed** | Denied | Allowed (Emergency / Admin) |
| Delete / Deactivate Vendor Master Record | **Allowed** | Denied | Admin Only |
| Quick-Add Provisional Vendor in RFQ (`PVND-XXXX`) | View Queue | **Allowed** | Allowed |
| Append Bidder to Open / Compared RFQ | Denied | **Allowed** | View / Audit |
| Enter Quotes, Compare Matrix & Award RFQ | Denied | **Allowed** | View / Audit |
| Promote `PVND-XXXX` → Official `VND-XXX` | **Primary Owner** | **Denied (SoD)** | **Backup Escalation Owner** |
| Convert Awarded RFQ → PO (`Approved` Vendor) | Denied | **Allowed** | View / Approve PO |
| Release 3-Way Match Bill Payout (`Payment Hold`) | Unlocks via Bank KYC | Denied | View / Audit |

> **Why Segregation of Duties (SoD) Remains 100% Intact**: Person B can **never** self-approve a provisional vendor for PO issuance or financial payout. Even when Person A is unavailable during an emergency, promotion or one-time PO release requires an **independent checker** (`PO / PR Approver` or `Admin`), while bank payout remains locked until full KYC is completed.

### 7.3 Concrete Codebase Touchpoints for Implementation in `SPIND-Purchase`

1. **Vendor Status & Filtering Enhancement (`masterRepo.js` & `RfqPage.jsx`)**:
   - Support `vendor_status` values: `'Approved'`, `'Provisional (RFQ Only)'`, `'One-Time PO (Payment Hold)'`, and `'Not Approved'`.
   - In `RfqPage.jsx`, filter out `'Not Approved'` / `active === false` vendors from the RFQ checklist, while displaying `'Approved'` and `'Provisional (RFQ Only)'` vendors (with an amber `PROVISIONAL` badge on `PVND-XXXX` records).
   - Update `deleteVendor(id)` in `masterRepo.js` to also block deletion if `(db.rfqs || []).some(r => r.quotes.some(q => q.vendor_id === numId))`.
2. **Quick-Add Provisional Vendor Modal inside `RfqPage.jsx`**:
   - Add **`+ Add Provisional Vendor`** next to `"Select Vendors (min 2) *"` and **`+ Add Bidder`** inside the active Quote Comparison Matrix header (when `activeRfq.status` is `'open'` or `'compared'`).
   - Call `createProvisionalVendor({ vendor_name, contact_name, contact_phone, contact_email, state, state_code, gst_no })`:
     - Runs fuzzy duplicate check (`findSimilarVendors`) on `gst_no`, `contact_phone`, and `vendor_name`.
     - Mints `PVND-0001` via `nextDocNumber(db, 'PVND', 'PVND')` with `vendor_status: 'Provisional (RFQ Only)'`.
   - Add `addVendorToOpenRfq(rfqId, vendorId)` in `rfqRepo.js` so late-interested vendors can join an active comparison matrix without re-floating the RFQ.
3. **Pre-PO Vendor Compliance Gate (`RfqPage.jsx`, `CreatePurchaseOrderPage.jsx`, `poRepo.js`)**:
   - Mirror the existing `hasUnpromoted` material check on `RfqPage.jsx` (line 301) and `savePO()` in `poRepo.js` (line 158):
     - Check whether the awarded vendor's current `db.vendors` record has `vendor_status` in `['Approved', 'One-Time PO (Payment Hold)']`.
     - If `vendor_status === 'Provisional (RFQ Only)'`, display an amber **Pre-PO Vendor KYC Gate** banner with buttons for **"Promote Vendor (Master Admin / Approver)"** or **"Request Urgent Escalation"**, blocking `savePO()` until promoted.
4. **Vendor Promotion & Retroactive Backfill (`ProvisionalQueuePage.jsx` & `masterRepo.js`)**:
   - Add a **"Provisional Vendors Pending KYC"** tab alongside Unlisted Materials in `/masters/provisional-queue` (and increment the Navbar badge count).
   - `promoteProvisionalVendor({ vendorId, mode: 'promote_new' | 'map_existing', fullKycPayload, targetExistingVendorId })` converts `PVND-0001` → `VND-XXX` (or merges into an existing vendor ID) and retroactively updates `rfq.quotes[]` across all linked RFQs.

---

## 8. Alternate / Equivalent Material Offered by a Floated Vendor

### 8.1 Scenario
A PR requests **Material A** (e.g., *SKF Bearing 6204-2Z* or *PP Grade H110MA*), and RFQs are floated to multiple vendors. During quotation entry, one of the floated vendors offers **Material B**—a different brand, grade, or specification intended for the **same purpose**.

### 8.2 Implemented Flow (`RfqPage.jsx`, `rfqRepo.js`, `CreatePurchaseOrderPage.jsx`, `masterRepo.js`)
1. **Per-Vendor Alternate Material Option in RFQ Matrix**:
   - Inside every floated vendor's line cell in **Quote Comparison Matrix**, checking **`Offering other / alternate material`** expands an inline alternate-material panel with two modes:
     - **`From Master`**: Pick an existing equivalent SKU (and RM grade if Raw Materials) from `db.materials`.
     - **`Specify Other`**: Enter custom offered details (`Offered Material Name *`, `Brand / Grade`, `Unit`) when the substitute is not yet in Material Master.
   - Both modes include **`Specs / equivalence notes`** to document why the alternate fits the requirement.
   - Vendor column headers display an **`Alt Material`** badge whenever any line includes an alternate offer.
2. **Provisional Tracking (`PROV-XXXX`) & Pre-Award Material Master Gate**:
   - Saving an unlisted (`Specify Other`) alternate automatically mints a `PROV-XXXX` code (`alt_provisional_code`) and queues it in **Provisional Promotion Queue** (`/masters/provisional-queue`), allowing full Landed Cost & `L1` comparison immediately.
   - **Pre-Award Material Master Gate (`RfqPage.jsx` & `awardRfqVendor()` in `rfqRepo.js`)**: **Before awarding** a vendor who offered an alternate material, that material **must** either:
     1. Be selected from existing Material Master SKUs (`From Master`), **OR**
     2. Be added as a new SKU / mapped to an existing SKU via **`Add / Map in Master`** (`PromoteMaterialModal`), which retroactively backfills `rfq.quotes[].line_quotes[]` and unlocks **`Award Vendor`**.
3. **PO & Stock Traceability**:
   - Converting the Awarded RFQ → PO (`CreatePurchaseOrderPage.jsx`) populates the PO line with the **actual awarded alternate material** (`alt_material_id`, `alt_material_name`, `alt_grade`, `alt_unit`, `alt_hsn_code`) while preserving the `pr_id` / `pr_item_id` link and flagging `is_alternate_material: true` (`Alternate offered for PR item: <original name>`). This ensures GRN, QC, Stock Book, and 3-Way Invoice Match track exact physical inventory while closing the original PR line cleanly.
