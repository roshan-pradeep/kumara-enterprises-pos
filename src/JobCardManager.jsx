import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  updateDoc,
  deleteDoc,
  doc,
  setDoc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
  getDocs,
  where,
  runTransaction,
} from "firebase/firestore";
import { db } from "./firebase";
import { isAndroid, printHtmlElementViaRawBt } from "./mobilePrintHelper";
import CameraScannerModal from "./CameraScannerModal";

// Escape HTML entities before injecting dynamic values into print templates
const escapeHtml = (str) =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// Job card status badges and colors
const STATUS_META = {
  pending: { labelSi: "Pending", labelEn: "Pending", bg: "#fef3c7", color: "#92400e" },
  in_progress: { labelSi: "In Progress", labelEn: "In Progress", bg: "#dbeafe", color: "#1e40af" },
  waiting_parts: { labelSi: "Waiting Parts", labelEn: "Waiting Parts", bg: "#fae8ff", color: "#86198f" },
  completed: { labelSi: "Completed", labelEn: "Completed", bg: "#dcfce7", color: "#166534" },
  delivered: { labelSi: "Delivered", labelEn: "Delivered", bg: "#e5e7eb", color: "#111827" },
};

// Delivered jobs are excluded from top filter tabs and accessed via All / action menu
const FILTER_KEYS = ["all", "pending", "in_progress", "waiting_parts", "completed"];

const emptyForm = {
  customerName: "",
  phone: "",
  vehicleNo: "",
  vehicleModel: "",
  mileage: "",
  mechanic: "",
  complaints: "",
  status: "pending",
  items: [], // { id, type: "part" | "labor", productId?, barcode?, rackNo?, name, qty, price, cost? }
};

const emptyItemDraft = {
  type: "part",
  productId: undefined,
  barcode: "",
  rackNo: "",
  name: "",
  qty: 1,
  price: "",
  cost: 0,
};

// Shared read-only style for the View Job Card modal
const readOnlyFieldStyle = {
  padding: "9px 11px",
  border: "1px solid #cbd5e1",
  borderRadius: "4px",
  background: "#f9fafb",
  color: "#111827",
  fontSize: "13.5px",
  outline: "none",
};

const generateJobNo = () => {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `JC-${n}`;
};

// Normalize Sri Lankan phone numbers for wa.me links
const normalizePhoneForWa = (phone) => {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("94")) return digits;
  if (digits.startsWith("0")) return `94${digits.slice(1)}`;
  return digits;
};

const parsePrice = (val) => {
  const num = parseFloat(String(val ?? 0).replace(/,/g, ""));
  return Number.isFinite(num) ? num : 0;
};

// Convert undefined fields to null so Firestore accepts payloads cleanly
const sanitizeForFirestore = (value) => {
  if (value === undefined) return null;
  if (value === null || typeof value !== "object") return value;
  if (value instanceof Date) return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForFirestore(item));
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (v !== undefined) {
      out[k] = sanitizeForFirestore(v);
    }
  }
  return out;
};

const formatDateTime = (d = new Date()) => {
  const pad = (n) => String(n).padStart(2, "0");
  const yyyy = d.getFullYear();
  const mm = pad(d.getMonth() + 1);
  const dd = pad(d.getDate());
  let h = d.getHours();
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  const min = pad(d.getMinutes());
  return `${yyyy}/${mm}/${dd} ${pad(h)}:${min} ${ampm}`;
};

// Format Firestore Timestamp, Date, or string for read-only display
const formatJobDateTime = (job) => {
  const raw = job?.createdAt || job?.date || job?.jobDate;
  if (!raw) return "—";
  if (typeof raw?.toDate === "function") {
    return raw.toDate().toLocaleString();
  }
  if (raw instanceof Date) {
    return raw.toLocaleString();
  }
  return String(raw);
};

// Aggregate spare-part quantities by product ID for stock delta calculations
const aggregatePartsByProduct = (items = [], productsList = []) => {
  const map = new Map();
  for (const it of items) {
    if (it?.type === "labor") continue;
    const qty = Number(it?.qty) || 0;
    if (qty <= 0) continue;

    let prodId = it?.productId || null;
    if (!prodId && it?.barcode) {
      const cleanCode = String(it.barcode).trim().toLowerCase();
      const matched = productsList.find(
        (p) => String(p.upc_code || "").trim().toLowerCase() === cleanCode
      );
      if (matched) prodId = matched.id;
    }
    if (!prodId) continue;

    map.set(prodId, (map.get(prodId) || 0) + qty);
  }
  return map;
};

export default function JobCardManager({
  lang = "si",
  showRoundAlert,
  onConvertToBill,
  productsCollection = "products",
  cashierName = "kumara",
}) {
  const [jobs, setJobs] = useState([]);
  const [products, setProducts] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Create / Edit modal state
  const [showModal, setShowModal] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [form, setForm] = useState(emptyForm);

  // Checkout / Payment modal state
  const [checkoutJob, setCheckoutJob] = useState(null);
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [paidInput, setPaidInput] = useState("");
  const [isSavingCheckout, setIsSavingCheckout] = useState(false);
  const paidInputRef = useRef(null);
  const [showScanner, setShowScanner] = useState(false);

  // Item row draft + spare part/service search dropdowns
  const [itemDraft, setItemDraft] = useState(emptyItemDraft);
  const [partSearch, setPartSearch] = useState("");
  const [showPartDropdown, setShowPartDropdown] = useState(false);
  const [activePartIndex, setActivePartIndex] = useState(0);
  const [services, setServices] = useState([]);
  const [laborSearch, setLaborSearch] = useState("");
  const [showLaborDropdown, setShowLaborDropdown] = useState(false);
  const [activeLaborIndex, setActiveLaborIndex] = useState(0);

  // Action menu & read-only View Job Card modal state
  const [selectedJob, setSelectedJob] = useState(null);
  const [viewingJob, setViewingJob] = useState(null);

  const pageNavRefs = useRef([]);
  const modalRefs = useRef([]);
  const [toast, setToast] = useState(null);

  const notify = (type, siMsg, enMsg) => {
    const text = lang === "si" ? siMsg : enMsg;
    if (typeof showRoundAlert === "function") {
      showRoundAlert(text, type);
      return;
    }
    setToast({ type, text });
    clearTimeout(window.__jobToastTimer);
    window.__jobToastTimer = setTimeout(() => setToast(null), 2600);
  };

  // Firestore real-time Job Cards listener
  useEffect(() => {
    const q = query(collection(db, "jobCards"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(
      q,
      (snap) => {
        setJobs(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => {
        console.error("JobCard load error:", err);
      }
    );
    return () => unsub();
  }, []);

  // Firestore real-time Products listener
  useEffect(() => {
    const unsub = onSnapshot(
      collection(db, productsCollection),
      (snap) => {
        setProducts(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => {
        console.error("Products load error:", err);
      }
    );
    return () => unsub();
  }, [productsCollection]);

  // Firestore real-time Services listener
  useEffect(() => {
    const unsubServices = onSnapshot(
      collection(db, "services"),
      (snap) => {
        setServices(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => {
        console.error("Services load error:", err);
      }
    );
    return () => unsubServices();
  }, []);

  // Restore focus to page controls when modals close
  useEffect(() => {
    if (showModal || selectedJob || checkoutJob || viewingJob) return;
    const t = setTimeout(() => {
      pageNavRefs.current[0]?.focus();
    }, 60);
    return () => clearTimeout(t);
  }, [showModal, selectedJob, checkoutJob, viewingJob]);

  useEffect(() => {
    if (!showModal) return;
    const t = setTimeout(() => {
      modalRefs.current[1]?.focus();
    }, 60);
    return () => clearTimeout(t);
  }, [showModal]);

  useEffect(() => {
    if (!checkoutJob) return;
    const t = setTimeout(() => {
      paidInputRef.current?.focus();
      paidInputRef.current?.select?.();
    }, 60);
    return () => clearTimeout(t);
  }, [checkoutJob]);

  const calcTotal = (items = []) =>
    items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);

  const calcProfit = (items = []) =>
    items.reduce((sum, it) => {
      const qty = Number(it.qty) || 0;
      const rate = Number(it.price) || 0;
      const cost = it.type === "labor" ? 0 : Number(it.cost) || 0;
      return sum + (rate - cost) * qty;
    }, 0);

  // Apply stock delta inside Firestore transaction: ALL tx.get() reads before ANY tx.update() writes
  const applyStockDeltaInTransaction = async (tx, prevItems = [], nextItems = []) => {
    const prevMap = aggregatePartsByProduct(prevItems, products);
    const nextMap = aggregatePartsByProduct(nextItems, products);
    const allProductIds = new Set([...prevMap.keys(), ...nextMap.keys()]);

    const updates = [];

    // 1. Read all affected product documents first
    for (const prodId of allProductIds) {
      const prevQty = prevMap.get(prodId) || 0;
      const nextQty = nextMap.get(prodId) || 0;
      const delta = nextQty - prevQty; // + => deduct more, - => restore stock
      if (delta === 0) continue;

      const prodRef = doc(db, productsCollection, prodId);
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) continue;

      const data = prodSnap.data();
      const fieldKey = typeof data.stock === "number" ? "stock" : "qty";
      const currentVal = Number(data.stock ?? data.qty ?? 0);
      const updatedVal = Math.max(0, currentVal - delta);

      updates.push({ prodRef, fieldKey, updatedVal });
    }

    // 2. Apply all stock updates after reads complete
    for (const { prodRef, fieldKey, updatedVal } of updates) {
      tx.update(prodRef, { [fieldKey]: updatedVal });
    }
  };

  // Sync Completed / Delivered Job Card to `sales` using a deterministic ID to prevent duplicates
  const syncJobCardToSales = async (jobId, jobData) => {
    const salesRef = doc(db, "sales", `jobcard_${jobId}`);
    const isBilledStatus = jobData.status === "completed" || jobData.status === "delivered";

    if (!isBilledStatus) {
      try {
        await deleteDoc(salesRef);
      } catch {
        // Ignore if not yet synced
      }
      return;
    }

    const items = Array.isArray(jobData.items) ? jobData.items : [];
    const total = calcTotal(items);
    const profit = calcProfit(items);
    const paidAmount = parsePrice(jobData.paidAmount ?? total);

    await setDoc(
      salesRef,
      sanitizeForFirestore({
        source: "job_card",
        jobCardId: jobId,
        jobNo: jobData.jobNo || "",
        vehicleNo: jobData.vehicleNo || "",
        customerName: jobData.customerName || "",
        paymentMethod: jobData.paymentMethod || "cash",
        items,
        total,
        subtotal: total,
        paidAmount,
        profit,
        itemsCount: items.reduce((s, it) => s + (Number(it.qty) || 0), 0),
        createdAt: jobData.createdAt || serverTimestamp(),
        completedAt: serverTimestamp(),
      }),
      { merge: true }
    );
  };

  const filteredJobs = useMemo(() => {
    const term = searchText.trim().toLowerCase();
    return jobs.filter((j) => {
      const matchStatus = statusFilter === "all" || j.status === statusFilter;
      if (!matchStatus) return false;
      if (!term) return true;
      return (
        String(j.jobNo || "").toLowerCase().includes(term) ||
        String(j.vehicleNo || "").toLowerCase().includes(term) ||
        String(j.customerName || "").toLowerCase().includes(term) ||
        String(j.phone || "").toLowerCase().includes(term)
      );
    });
  }, [jobs, searchText, statusFilter]);

  const matchingProducts = useMemo(() => {
    const term = partSearch.trim().toLowerCase();
    if (!term) return products.slice(0, 8);
    return products
      .filter((p) =>
        [p.item_name_en, p.item_name_si, p.upc_code, p.rack_no].some((v) =>
          String(v || "").toLowerCase().includes(term)
        )
      )
      .slice(0, 8);
  }, [products, partSearch]);

  const matchingServices = useMemo(() => {
    const term = laborSearch.trim().toLowerCase();
    if (!term) return services.slice(0, 8);
    return services
      .filter((s) =>
        [
          s.service_name_en,
          s.item_name_en,
          s.service_name_si,
          s.item_name_si,
          s.upc_code,
          s.keywords,
        ].some((v) => String(v || "").toLowerCase().includes(term))
      )
      .slice(0, 8);
  }, [services, laborSearch]);

  useEffect(() => {
    setActivePartIndex(0);
  }, [partSearch, showPartDropdown]);

  useEffect(() => {
    setActiveLaborIndex(0);
  }, [laborSearch, showLaborDropdown]);

  const focusModalStep = (step) => {
    const el = modalRefs.current[step];
    if (el) {
      el.focus();
      if (el.tagName === "INPUT" && el.type === "text") {
        el.select?.();
      }
    }
  };

  const handleSelectProduct = (prod) => {
    const label = prod.item_name_en || prod.item_name_si || prod.upc_code || "";
    const unitPrice = Number(prod.our_price ?? prod.price ?? 0);
    const unitCost = Number(prod.cost ?? prod.purchase_price ?? 0);

    setItemDraft((prev) => ({
      ...prev,
      type: "part",
      productId: prod.id,
      barcode: prod.upc_code || "",
      rackNo: prod.rack_no || "",
      name: label,
      price: unitPrice,
      cost: unitCost,
    }));

    setPartSearch(label);
    setShowPartDropdown(false);
    setTimeout(() => focusModalStep(11), 20);
  };

  const handleSelectService = (srv) => {
    const en = srv.service_name_en || srv.item_name_en || "";
    const si = srv.service_name_si || srv.item_name_si || "";
    const label = en || si || srv.upc_code || "";
    const unitPrice = parsePrice(srv.our_price ?? srv.price ?? 0);

    setItemDraft((prev) => ({
      ...prev,
      type: "labor",
      productId: undefined,
      barcode: srv.upc_code || "",
      rackNo: "",
      name: label,
      price: unitPrice,
      cost: 0,
    }));

    setLaborSearch(label);
    setShowLaborDropdown(false);
    setTimeout(() => focusModalStep(11), 20);
  };

  const openCreate = () => {
    setEditingJob(null);
    setForm(emptyForm);
    setItemDraft(emptyItemDraft);
    setPartSearch("");
    setLaborSearch("");
    setShowPartDropdown(false);
    setShowLaborDropdown(false);
    setShowModal(true);
  };

  const openEdit = (job) => {
    setSelectedJob(null);
    setEditingJob(job);
    setForm({
      customerName: job.customerName || "",
      phone: job.phone || "",
      vehicleNo: job.vehicleNo || "",
      vehicleModel: job.vehicleModel || "",
      mileage: job.mileage ?? "",
      mechanic: job.mechanic || "",
      complaints: job.complaints || "",
      status: job.status || "pending",
      items: Array.isArray(job.items) ? job.items : [],
    });
    setItemDraft(emptyItemDraft);
    setPartSearch("");
    setLaborSearch("");
    setShowPartDropdown(false);
    setShowLaborDropdown(false);
    setShowModal(true);
  };

  const openCheckoutModal = (job) => {
    setSelectedJob(null);
    const total = calcTotal(job.items);
    const initialPaid = Number(job.paidAmount ?? 0);
    setCheckoutJob({ ...job, totalAmount: total });
    setPaymentMethod(job.paymentMethod === "card" ? "card" : "cash");
    setPaidInput(initialPaid > 0 ? String(initialPaid) : "");
  };

  const checkoutTotal = useMemo(
    () => (checkoutJob ? calcTotal(checkoutJob.items) : 0),
    [checkoutJob]
  );
  const checkoutPaid = useMemo(() => parsePrice(paidInput), [paidInput]);
  const checkoutBalance = useMemo(
    () => checkoutPaid - checkoutTotal,
    [checkoutPaid, checkoutTotal]
  );
  const checkoutBillCredit = useMemo(
    () => Math.max(0, checkoutTotal - checkoutPaid),
    [checkoutTotal, checkoutPaid]
  );

  // Sum prior credit balances for the same phone or vehicle number
  const computeTotalCreditForJob = async (job, billCredit) => {
    const cleanPhone = String(job.phone || "").replace(/\D/g, "");
    const cleanVehicle = String(job.vehicleNo || "").trim().toUpperCase();
    let previousCredit = 0;

    try {
      const queries = [];
      if (cleanPhone) {
        queries.push(
          getDocs(query(collection(db, "jobCards"), where("phone", "==", job.phone.trim())))
        );
      }
      if (cleanVehicle) {
        queries.push(
          getDocs(query(collection(db, "jobCards"), where("vehicleNo", "==", cleanVehicle)))
        );
      }
      if (queries.length > 0) {
        const snaps = await Promise.all(queries);
        const seen = new Map();
        snaps.forEach((snap) => {
          snap.docs.forEach((d) => {
            if (d.id !== job.id && !seen.has(d.id)) {
              seen.set(d.id, d.data());
            }
          });
        });
        seen.forEach((data) => {
          previousCredit += Math.max(
            0,
            parsePrice(data.creditAmount ?? data.billCredit ?? 0)
          );
        });
      }
    } catch (err) {
      console.warn("Previous credit lookup skipped:", err);
    }

    return previousCredit + billCredit;
  };

  // Thermal receipt / RawBT printing for a job card
  const handlePrintJobCard = (job, paymentSummary = null) => {
    const items = Array.isArray(job.items) ? job.items : [];
    const partItems = items.filter((it) => it?.type !== "labor");

    const totalAmount =
      paymentSummary?.subtotal ??
      items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);
    const paidAmount = paymentSummary?.paidAmount ?? parsePrice(job.paidAmount ?? totalAmount);
    const balance = paymentSummary?.balance ?? paidAmount - totalAmount;
    const billCredit = paymentSummary?.billCredit ?? Math.max(0, totalAmount - paidAmount);
    const totalCredit = paymentSummary?.totalCredit ?? billCredit;
    const methodLabel = (
      paymentSummary?.paymentMethod ||
      job.paymentMethod ||
      "cash"
    ).toUpperCase();

    const partCount = partItems.reduce((sum, it) => sum + (Number(it.qty) || 1), 0);
    const countBoxHtml =
      partCount > 0 ? `<div class="count-box">භාණ්ඩ ගණන : ${partCount}</div>` : "";

    const rowsHtml = items
      .map((it, i) => {
        const qty = Number(it.qty) || 0;
        const rate = Number(it.price) || 0;
        const amt = qty * rate;
        return `
          <tr>
            <td>${i + 1}</td>
            <td>${escapeHtml(it.type === "labor" ? "Labor" : "Part")}</td>
            <td>${escapeHtml(it.name || "")}${it.rackNo ? ` <small>(Rack: ${escapeHtml(it.rackNo)})</small>` : ""}</td>
            <td class="num">${qty}</td>
            <td class="num">${rate.toFixed(2)}</td>
            <td class="num">${amt.toFixed(2)}</td>
          </tr>
        `;
      })
      .join("");

    const receiptStyles = `
      <style>
        .center { text-align: center; }
        .logo { max-width: 105px; height: auto; display: block; margin: 0 auto 4px; }
        .brand-en { font-weight: 800; font-size: 8px; letter-spacing: 0.5px; }
        .brand-si { font-size: 8px; font-weight: 700; margin-top: 2px; }
        .muted { font-size: 10.5px; color: #000; }
        .hr { border-top: 1px dashed #000; margin: 7px 0; }
        .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 6px; font-size: 10.5px; }
        table.items-table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 10.5px; table-layout: fixed; }
        table.items-table th, table.items-table td { border-bottom: 1px solid #d1d5db; padding: 4px 2px; vertical-align: top; word-wrap: break-word; }
        table.items-table th { text-align: left; border-top: 1px solid #000; border-bottom: 1px solid #000; }
        .num { text-align: right; white-space: nowrap; }
        table.totals-table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 11px; table-layout: fixed; }
        table.totals-table td { border: none; padding: 2px 2px; vertical-align: bottom; }
        .totals-label { text-align: left; white-space: nowrap; font-weight: 700; }
        .totals-val { text-align: right; white-space: nowrap; font-weight: 700; }
        .totals-row-grand td { font-size: 13px; font-weight: 800; padding-top: 4px; }
        .summary-row { display: flex; justify-content: space-between; margin: 3px 0; }
        .count-box { border: 1px solid #000; padding: 5px 8px; text-align: center; font-weight: 700; margin: 8px 0; font-size: 11.5px; }
        .credit-box { border-top: 1px dashed #000; padding-top: 6px; margin-top: 6px; font-size: 11px; }
        .footer { text-align: center; margin-top: 10px; font-size: 10.5px; }
      </style>
    `;

    const receiptBodyHtml = `
      <div class="center">
        <img class="logo" src="/logo.png" alt="Kumara Enterprises" onerror="this.style.display='none'" />
        <div class="brand-en">KUMARA ENTERPRISES & BAJAJ SERVICE CENTRE</div>
        <div class="brand-si">කුමාර එන්ටර්ප්‍රයිසස් ඇන්ඩ් බජාජ් සර්විස් සෙන්ටර්</div>
        <div class="muted">මිරිස්වත්ත, බෙන්තොට</div>
        <div class="muted">077-4231250</div>
      </div>
      <div class="hr"></div>
      <div style="display:flex; justify-content:space-between; font-size:10.5px; margin-bottom:4px;">
        <span><b>Job No:</b> ${escapeHtml(job.jobNo || "")}</span>
        <span><b>Cashier:</b> ${escapeHtml(cashierName)}</span>
      </div>
      <div style="display:flex; justify-content:space-between; font-size:10.5px; margin-bottom:5px;">
        <span><b>Date:</b> ${escapeHtml(formatDateTime())}</span>
        <span><b>${escapeHtml(methodLabel)}</b></span>
      </div>
      <div class="meta-grid">
        <div><b>Vehicle No:</b> ${escapeHtml(job.vehicleNo || "-")}</div>
        <div><b>Model:</b> ${escapeHtml(job.model || job.vehicleModel || "-")}</div>
        <div><b>Customer:</b> ${escapeHtml(job.customerName || "-")}</div>
        <div><b>Phone:</b> ${escapeHtml(job.phone || "-")}</div>
        <div><b>Mileage:</b> ${job.mileage ? `${escapeHtml(job.mileage)} km` : "-"}</div>
        <div><b>Mechanic:</b> ${escapeHtml(job.mechanic || "-")}</div>
      </div>
      <div style="margin-top:6px; font-size:10.5px; color:#000;">
        <b>Complaints / Work Notes:</b>
        <div>${escapeHtml(job.complaints || job.notes || job.workNotes || "-")}</div>
      </div>
      <table class="items-table">
        <colgroup>
          <col style="width:8%;" /><col style="width:14%;" /><col style="width:34%;" />
          <col style="width:10%;" /><col style="width:16%;" /><col style="width:18%;" />
        </colgroup>
        <thead>
          <tr>
            <th>#</th><th>Type</th><th>Desc</th>
            <th class="num">Qty</th><th class="num">Rate</th><th class="num">Amt</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <table class="totals-table">
        <colgroup>
          <col style="width:8%;" /><col style="width:14%;" /><col style="width:34%;" />
          <col style="width:10%;" /><col style="width:16%;" /><col style="width:18%;" />
        </colgroup>
        <tbody>
          <tr class="totals-row-grand">
            <td colspan="4" class="totals-label">මුළු එකතුව:</td>
            <td colspan="2" class="totals-val">${totalAmount.toFixed(2)}</td>
          </tr>
          <tr>
            <td colspan="4" class="totals-label">ගෙවූ මුදල:</td>
            <td colspan="2" class="totals-val">${paidAmount.toFixed(2)}</td>
          </tr>
          <tr>
            <td colspan="4" class="totals-label">ඉතිරි මුදල:</td>
            <td colspan="2" class="totals-val">${balance.toFixed(2)}</td>
          </tr>
        </tbody>
      </table>
      ${countBoxHtml}
      ${
        billCredit > 0 || totalCredit > 0
          ? `
      <div class="credit-box">
        <div class="summary-row"><span>මෙම බිලෙන් ඔබේ ණය මුදල :</span><span>${billCredit.toFixed(2)}</span></div>
        <div class="summary-row"><span>ඔබගේ මුළු ණය මුදල :</span><span>${totalCredit.toFixed(2)}</span></div>
      </div>`
          : ""
      }
      <div class="hr"></div>
      <div class="footer">
        <div style="font-weight:700; font-size:11.5px;">ස්තූතියි. නැවත එන්න</div>
        <div class="muted" style="margin-top:3px;">POS SYSTEM by @ Layer.lk 0768930288.</div>
      </div>
    `;

    if (isAndroid()) {
      const tempDiv = document.createElement("div");
      tempDiv.style.position = "fixed";
      tempDiv.style.left = "-9999px";
      tempDiv.style.top = "0";
      tempDiv.style.width = "576px";
      tempDiv.style.background = "#fff";
      tempDiv.style.color = "#000";
      tempDiv.style.padding = "10px";
      tempDiv.style.fontFamily = "Arial, sans-serif";
      tempDiv.innerHTML = `${receiptStyles}${receiptBodyHtml}`;
      document.body.appendChild(tempDiv);

      printHtmlElementViaRawBt(tempDiv, 576)
        .catch((err) => {
          console.error("RawBT print error:", err);
          notify("error", "RawBT app එක open කරන්න බැරි වුණා!", "Failed to open RawBT!");
        })
        .finally(() => {
          if (tempDiv.parentNode) tempDiv.parentNode.removeChild(tempDiv);
        });
      return;
    }

    const win = window.open("", "_blank", "width=950,height=750");
    if (!win) {
      notify("warning", "Popup block වෙලා — allow කරන්න!", "Popup blocked! Please allow popups.");
      return;
    }

    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Job Card - ${escapeHtml(job.jobNo || "")}</title>
          ${receiptStyles}
          <style>
            @page { size: 80mm auto; margin: 2mm 2mm 2mm 6mm; }
            body { font-family: Arial, sans-serif; width: 74mm; margin: 0 0 0 auto; padding: 6px 8px 6px 14px; box-sizing: border-box; color: #000; font-size: 11.5px; }
            @media print { body { width: 74mm; margin: 0 0 0 auto; padding: 0 4px 0 12px; } }
          </style>
        </head>
        <body>
          ${receiptBodyHtml}
          <script>
            window.onload = () => { setTimeout(() => { window.print(); window.close(); }, 200); };
          </script>
        </body>
      </html>
    `);
    win.document.close();
  };

  // Persist payment, mark job as delivered, sync sales, and optionally print
  const handleCheckoutConfirm = async (shouldPrint) => {
    if (!checkoutJob || isSavingCheckout) return;
    setIsSavingCheckout(true);

    const subtotal = calcTotal(checkoutJob.items);
    const paidAmount = checkoutPaid;
    const balance = paidAmount - subtotal;
    const billCredit = Math.max(0, subtotal - paidAmount);
    const totalCredit = await computeTotalCreditForJob(checkoutJob, billCredit);

    const paymentPayload = {
      status: "delivered",
      deliveredAt: serverTimestamp(),
      paymentMethod,
      paidAmount,
      balance,
      creditAmount: billCredit,
      totalCreditAtBilling: totalCredit,
      paymentStatus: billCredit <= 0 ? "paid" : paidAmount > 0 ? "partial" : "credit",
      updatedAt: serverTimestamp(),
    };

    try {
      await updateDoc(
        doc(db, "jobCards", checkoutJob.id),
        sanitizeForFirestore(paymentPayload)
      );

      const jobSnapshot = {
        ...checkoutJob,
        ...paymentPayload,
        totalAmount: subtotal,
      };

      await syncJobCardToSales(checkoutJob.id, jobSnapshot);

      setCheckoutJob(null);
      notify(
        "success",
        shouldPrint
          ? "Delivered ලෙස mark වෙලා print වෙනවා!"
          : "Delivered ලෙස save වුණා!",
        shouldPrint
          ? "Marked Delivered & printing!"
          : "Saved & marked Delivered!"
      );

      if (shouldPrint) {
        handlePrintJobCard(jobSnapshot, {
          subtotal,
          paidAmount,
          balance,
          billCredit,
          totalCredit,
          paymentMethod,
        });
      }
    } catch (err) {
      console.error("Checkout save error:", err);
      notify("error", "Payment save කිරීමේදී දෝෂයක්!", "Failed to save payment!");
    } finally {
      setIsSavingCheckout(false);
    }
  };

  const addItemRow = () => {
    if (!itemDraft.name.trim()) {
      notify("warning", "Part/Labor නම දාන්න!", "Enter part or labor name!");
      focusModalStep(10);
      return;
    }
    const qty = Math.max(1, Number(itemDraft.qty) || 1);
    const price = Math.max(0, Number(itemDraft.price) || 0);
    setForm((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          type: itemDraft.type,
          productId: itemDraft.type === "part" ? itemDraft.productId : undefined,
          barcode: itemDraft.type === "part" ? itemDraft.barcode : "",
          rackNo: itemDraft.type === "part" ? itemDraft.rackNo : "",
          name: itemDraft.name.trim(),
          qty,
          price,
          cost: itemDraft.type === "part" ? Number(itemDraft.cost) || 0 : 0,
        },
      ],
    }));
    setItemDraft(emptyItemDraft);
    setPartSearch("");
    setLaborSearch("");
    setShowPartDropdown(false);
    setShowLaborDropdown(false);
    setTimeout(() => focusModalStep(10), 20);
  };

  const removeItemRow = (id) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== id),
    }));
  };

  // Create or update a job card while atomically applying stock deltas
  const handleSaveJob = async (e) => {
    e?.preventDefault?.();
    if (!form.vehicleNo.trim() && !form.customerName.trim()) {
      notify("warning", "Vehicle No හෝ Customer Name දාන්න!", "Enter Vehicle No or Customer Name!");
      focusModalStep(1);
      return;
    }

    const totalAmount = calcTotal(form.items);
    const cleanItems = (form.items || []).map((it) => ({
      id: it.id,
      type: it.type === "labor" ? "labor" : "part",
      productId: it.productId ?? null,
      barcode: it.barcode || "",
      rackNo: it.rackNo || "",
      name: String(it.name || "").trim(),
      qty: Number(it.qty) || 1,
      price: parsePrice(it.price ?? 0),
      cost: it.type === "labor" ? 0 : parsePrice(it.cost ?? 0),
    }));

    const payload = {
      customerName: form.customerName.trim(),
      phone: form.phone.trim(),
      vehicleNo: form.vehicleNo.trim().toUpperCase(),
      vehicleModel: form.vehicleModel.trim(),
      mileage: Number(form.mileage || 0),
      mechanic: form.mechanic.trim(),
      complaints: form.complaints.trim(),
      status: form.status,
      items: cleanItems,
      totalAmount,
      updatedAt: serverTimestamp(),
    };

    const cleanPayload = sanitizeForFirestore(payload);

    try {
      let targetJobId = editingJob?.id;

      if (editingJob) {
        const prevItems = Array.isArray(editingJob.items) ? editingJob.items : [];
        const jcRef = doc(db, "jobCards", editingJob.id);

        await runTransaction(db, async (tx) => {
          await applyStockDeltaInTransaction(tx, prevItems, cleanItems);
          tx.update(jcRef, cleanPayload);
        });

        await syncJobCardToSales(editingJob.id, {
          ...editingJob,
          ...cleanPayload,
        });
        notify("success", "Job Card & Stock update වුණා!", "Job Card & Stock updated!");
      } else {
        const newDocRef = doc(collection(db, "jobCards"));
        targetJobId = newDocRef.id;
        const jobNo = generateJobNo();

        await runTransaction(db, async (tx) => {
          await applyStockDeltaInTransaction(tx, [], cleanItems);
          tx.set(newDocRef, {
            ...cleanPayload,
            jobNo,
            createdAt: serverTimestamp(),
          });
        });

        await syncJobCardToSales(targetJobId, {
          ...cleanPayload,
          jobNo,
        });
        notify("success", "Job Card save වෙලා Stock අඩු වුණා!", "Job Card created & stock deducted!");
      }

      setShowModal(false);
      setEditingJob(null);
    } catch (err) {
      console.error("Save JobCard error:", err);
      notify("error", "Save කිරීමේදී දෝෂයක්!", "Failed to save Job Card!");
    }
  };

  const handleQuickStatus = async (job, nextStatus) => {
    setSelectedJob(null);
    try {
      const statusUpdate =
        nextStatus === "delivered"
          ? { status: nextStatus, deliveredAt: serverTimestamp(), updatedAt: serverTimestamp() }
          : { status: nextStatus, updatedAt: serverTimestamp() };
      await updateDoc(doc(db, "jobCards", job.id), statusUpdate);
      await syncJobCardToSales(job.id, { ...job, status: nextStatus });
      notify("success", "Status update වුණා!", "Status updated!");
    } catch (err) {
      console.error("Status error:", err);
      notify("error", "Status update කරන්න බැරි වුණා!", "Failed to update status!");
    }
  };

  // Delete job card, restore stock in a transaction, and remove synced sale record
  const handleDeleteJob = async (job) => {
    setSelectedJob(null);
    try {
      const prevItems = Array.isArray(job.items) ? job.items : [];
      const jcRef = doc(db, "jobCards", job.id);

      await runTransaction(db, async (tx) => {
        await applyStockDeltaInTransaction(tx, prevItems, []);
        tx.delete(jcRef);
      });

      try {
        await deleteDoc(doc(db, "sales", `jobcard_${job.id}`));
      } catch {
        // Ignore if not synced
      }

      notify("success", "Job Card delete වෙලා Stock restore වුණා!", "Job Card deleted & stock restored!");
    } catch (err) {
      console.error("Delete JobCard error:", err);
      notify("error", "Delete කරන්න බැරි වුණා!", "Failed to delete Job Card!");
    }
  };

  const openWhatsApp = (job) => {
    const waPhone = normalizePhoneForWa(job.phone);
    const st = STATUS_META[job.status]?.labelEn || job.status;
    const text =
      `Kumara Enterprises - Job Card ${job.jobNo || ""}\n` +
      `Vehicle: ${job.vehicleNo || "-"}\n` +
      `Status: ${st}\n` +
      `Total: Rs. ${Number(job.totalAmount || 0).toFixed(2)}`;
    const url = waPhone
      ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  };

  // Keyboard navigation for top bar and filter buttons
  const handlePageKeyDown = (e, idx) => {
    const total = pageNavRefs.current.length;
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      if (idx === 1 && e.key === "ArrowRight") return;
      e.preventDefault();
      pageNavRefs.current[(idx + 1) % total]?.focus();
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      if (idx === 1 && e.key === "ArrowLeft") return;
      e.preventDefault();
      pageNavRefs.current[(idx - 1 + total) % total]?.focus();
    } else if (e.key === "Enter" && idx !== 1) {
      e.preventDefault();
      pageNavRefs.current[idx]?.click();
    }
  };

  // Step-by-step keyboard navigation and dropdown selection inside Create/Edit modal
  const handleModalStepKeyDown = (e, step, nextStep, prevStep) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setShowModal(false);
      return;
    }

    if (step === 10 && itemDraft.type === "part" && showPartDropdown && matchingProducts.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActivePartIndex((i) => (i + 1) % matchingProducts.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActivePartIndex((i) => (i - 1 + matchingProducts.length) % matchingProducts.length);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        handleSelectProduct(matchingProducts[activePartIndex] || matchingProducts[0]);
        return;
      }
    }

    if (step === 10 && itemDraft.type === "labor" && showLaborDropdown && matchingServices.length > 0) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveLaborIndex((i) => (i + 1) % matchingServices.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveLaborIndex((i) => (i - 1 + matchingServices.length) % matchingServices.length);
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        handleSelectService(matchingServices[activeLaborIndex] || matchingServices[0]);
        return;
      }
    }

    const isSelect = e.currentTarget.tagName === "SELECT";
    const isTextarea = e.currentTarget.tagName === "TEXTAREA";

    if (e.key === "Enter") {
      if (isTextarea && e.shiftKey) return;
      if (step === 13) {
        e.preventDefault();
        addItemRow();
        return;
      }
      if (step === 14) {
        e.preventDefault();
        handleSaveJob(e);
        return;
      }
      if (step === 15) {
        e.preventDefault();
        setShowModal(false);
        return;
      }
      e.preventDefault();
      focusModalStep(nextStep);
      return;
    }

    const modifierArrow = e.altKey || e.ctrlKey;
    if (e.key === "ArrowRight" || (e.key === "ArrowDown" && ((!isSelect && !isTextarea) || modifierArrow))) {
      if (!modifierArrow && e.currentTarget.tagName === "INPUT" && e.key === "ArrowRight") return;
      e.preventDefault();
      focusModalStep(nextStep);
    } else if (e.key === "ArrowLeft" || (e.key === "ArrowUp" && ((!isSelect && !isTextarea) || modifierArrow))) {
      if (!modifierArrow && e.currentTarget.tagName === "INPUT" && e.key === "ArrowLeft") return;
      e.preventDefault();
      focusModalStep(prevStep);
    }
  };

  return (
    <div style={{ padding: "24px", background: "#f8fafc", minHeight: "100%" }}>
      {/* Header & Create Button */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", marginBottom: "16px" }}>
        <h2 style={{ margin: 0, fontSize: "24px", fontWeight: 800, color: "#111827" }}>
          Job Cards / Service Tickets
        </h2>
        <button
          ref={(el) => (pageNavRefs.current[0] = el)}
          type="button"
          onClick={openCreate}
          onKeyDown={(e) => handlePageKeyDown(e, 0)}
          style={{
            background: "#dc2626",
            color: "#fff",
            border: "none",
            padding: "10px 18px",
            borderRadius: "6px",
            fontWeight: 700,
            cursor: "pointer",
            outlineOffset: "3px",
          }}
        >
          + New Job Card
        </button>
      </div>

      {/* Search & Status Filter */}
      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginBottom: "18px" }}>
        <input
          ref={(el) => (pageNavRefs.current[1] = el)}
          type="text"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          onKeyDown={(e) => handlePageKeyDown(e, 1)}
          placeholder="Search Vehicle No / Job No / Customer / Phone..."
          style={{
            width: "320px",
            maxWidth: "100%",
            padding: "9px 12px",
            border: "1px solid #374151",
            borderRadius: "6px",
            background: "#fff",
          }}
        />
        {FILTER_KEYS.map((st, idx) => (
          <button
            key={st}
            ref={(el) => (pageNavRefs.current[2 + idx] = el)}
            type="button"
            onClick={() => setStatusFilter(st)}
            onKeyDown={(e) => handlePageKeyDown(e, 2 + idx)}
            style={{
              padding: "8px 12px",
              borderRadius: "6px",
              border: "1px solid #cbd5e1",
              background: statusFilter === st ? "#111827" : "#fff",
              color: statusFilter === st ? "#fff" : "#111827",
              fontWeight: 700,
              cursor: "pointer",
              fontSize: "12px",
              outlineOffset: "2px",
            }}
          >
            {st === "all" ? "All" : STATUS_META[st].labelEn}
          </button>
        ))}
      </div>

      {/* Job Cards Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "14px" }}>
        {filteredJobs.length === 0 ? (
          <div style={{ gridColumn: "1 / -1", background: "#e5e7eb", padding: "28px", borderRadius: "8px", textAlign: "center", fontWeight: 600 }}>
            No job cards found.
          </div>
        ) : (
          filteredJobs.map((job) => {
            const st = STATUS_META[job.status] || STATUS_META.pending;
            return (
              <div
                key={job.id}
                onClick={() => setSelectedJob(job)}
                style={{
                  background: "#fff",
                  border: "1px solid #cbd5e1",
                  borderRadius: "8px",
                  padding: "14px",
                  cursor: "pointer",
                  display: "flex",
                  flexDirection: "column",
                  gap: "6px",
                  color: "#111827",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <b style={{ fontSize: "14px" }}>{job.jobNo || "JC"}</b>
                  <span style={{ background: st.bg, color: st.color, padding: "2px 8px", borderRadius: "999px", fontSize: "11px", fontWeight: 700 }}>
                    {st.labelEn}
                  </span>
                </div>
                <div style={{ fontSize: "18px", fontWeight: 800 }}>{job.vehicleNo || "-"}</div>
                <div style={{ fontSize: "12px", color: "#374151" }}>
                  {job.vehicleModel || "-"} • {Number(job.mileage || 0)} km
                </div>
                <div style={{ fontSize: "12px" }}>
                  <b>{job.customerName || "-"}</b> {job.phone ? `(${job.phone})` : ""}
                </div>
                {job.complaints && (
                  <div style={{ fontSize: "12px", color: "#4b5563", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {job.complaints}
                  </div>
                )}
                <div style={{ marginTop: "6px", fontWeight: 800, fontSize: "14px", textAlign: "right" }}>
                  Rs. {Number(job.totalAmount || 0).toFixed(2)}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Card Action Menu */}
      {selectedJob && (
        <div
          onClick={() => setSelectedJob(null)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 999 }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: "8px", padding: "18px", width: "320px", display: "flex", flexDirection: "column", gap: "8px" }}
          >
            <div style={{ fontWeight: 800, textAlign: "center", color: "#111827" }}>
              {selectedJob.jobNo} — {selectedJob.vehicleNo}
            </div>

            {/* Read-only preview for delivered job cards */}
            {selectedJob.status === "delivered" && (
              <button
                type="button"
                onClick={() => {
                  const jobToView = selectedJob;
                  setSelectedJob(null);
                  setViewingJob(jobToView);
                }}
                style={{ padding: "10px", background: "#1d4ed8", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
              >
                View Job Card
              </button>
            )}

            {selectedJob.status !== "delivered" && (
              <button
                onClick={() => openEdit(selectedJob)}
                style={{ padding: "10px", background: "#2563eb", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
              >
                Edit / Add Parts & Labor
              </button>
            )}

            {selectedJob.status !== "delivered" && (
              selectedJob.status === "completed" ? (
                <button
                  onClick={() => handleQuickStatus(selectedJob, "delivered")}
                  style={{ padding: "10px", background: "#0f766e", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
                >
                  Delivered
                </button>
              ) : (
                <button
                  onClick={() => handleQuickStatus(selectedJob, "completed")}
                  style={{ padding: "10px", background: "#16a34a", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
                >
                  Mark Completed
                </button>
              )
            )}

            <button
              onClick={() => openWhatsApp(selectedJob)}
              style={{ padding: "10px", background: "#059669", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
            >
              Send WhatsApp Update
            </button>

            <button
              onClick={() => openCheckoutModal(selectedJob)}
              style={{ padding: "10px", background: "#111827", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
            >
              Print Job Card
            </button>

            {typeof onConvertToBill === "function" && selectedJob.status !== "delivered" && (
              <button
                onClick={() => {
                  const jobToBill = selectedJob;
                  setSelectedJob(null);
                  onConvertToBill(jobToBill);
                }}
                style={{ padding: "10px", background: "#d97706", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
              >
                Convert to Bill
              </button>
            )}

            <button
              onClick={() => handleDeleteJob(selectedJob)}
              style={{ padding: "10px", background: "#dc2626", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
            >
              Delete
            </button>

            <button
              onClick={() => setSelectedJob(null)}
              style={{ padding: "8px", background: "#e5e7eb", border: "none", borderRadius: "6px", fontWeight: 600, cursor: "pointer" }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

     {/* Read-Only View Job Card Modal (Delivered jobs only, no edit actions) */}
      {viewingJob && (
        <div
          onClick={() => setViewingJob(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.65)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1200,
            padding: "16px",
            overflowY: "auto",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "Escape") setViewingJob(null);
            }}
            style={{
              width: "100%",
              maxWidth: "720px",
              maxHeight: "90vh",
              overflowY: "auto",
              background: "#fff",
              color: "#111827",
              borderRadius: "10px",
              padding: "22px 24px",
              boxShadow: "0 20px 50px rgba(0,0,0,0.35)",
            }}
          >
            <div style={{ marginBottom: "14px" }}>
              <div style={{ fontSize: "16px", fontWeight: 800, letterSpacing: "0.3px" }}>
                JOB NUMBER &nbsp; {viewingJob.jobNo || "—"}
              </div>
              <div style={{ fontSize: "15px", fontWeight: 700, marginTop: "4px" }}>
                Job Date &amp; Time &nbsp; {formatJobDateTime(viewingJob)}
              </div>
            </div>

            {/* Labeled read-only fields so values are clear without editable placeholders */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
                gap: "8px 12px",
                marginBottom: "10px",
              }}
            >
              {[
                { label: "Vehicle No", value: viewingJob.vehicleNo || "-" },
                {
                  label: "Vehicle Model",
                  value: viewingJob.vehicleModel || viewingJob.model || "-",
                },
                { label: "Customer Name", value: viewingJob.customerName || "-" },
                {
                  label: "Phone",
                  value: viewingJob.phone || viewingJob.customerPhone || "-",
                },
                {
                  label: "Mileage (km)",
                  value: viewingJob.mileage ? `${viewingJob.mileage} km` : "-",
                },
                {
                  label: "Mechanic",
                  value: viewingJob.mechanic || viewingJob.mechanicName || "-",
                },
              ].map((field) => (
                <div
                  key={field.label}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    ...readOnlyFieldStyle,
                    padding: "7px 10px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#4b5563",
                      whiteSpace: "nowrap",
                      minWidth: "96px",
                    }}
                  >
                    {field.label}:
                  </span>
                  <span
                    style={{
                      fontSize: "13.5px",
                      fontWeight: 600,
                      color: "#111827",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {field.value}
                  </span>
                </div>
              ))}
            </div>

            {/* Labeled read-only complaints / service notes */}
            <div
              style={{
                ...readOnlyFieldStyle,
                width: "100%",
                boxSizing: "border-box",
                marginBottom: "12px",
                minHeight: "66px",
              }}
            >
              <div
                style={{
                  fontSize: "12px",
                  fontWeight: 700,
                  color: "#4b5563",
                  marginBottom: "4px",
                }}
              >
                Complaints / Service notes:
              </div>
              <div style={{ fontSize: "13.5px", color: "#111827", whiteSpace: "pre-wrap" }}>
                {viewingJob.complaints || viewingJob.notes || viewingJob.workNotes || "-"}
              </div>
            </div>

            <div
              style={{
                border: "1px solid #d1d5db",
                borderRadius: "8px",
                padding: "12px 14px",
                marginBottom: "16px",
              }}
            >
              <div style={{ fontSize: "13px", fontWeight: 700, color: "#6b7280", marginBottom: "10px" }}>
                Parts &amp; Labor
              </div>

              {(Array.isArray(viewingJob.items) ? viewingJob.items : []).length === 0 ? (
                <div style={{ fontSize: "13px", color: "#6b7280", padding: "6px 0" }}>
                  No items recorded.
                </div>
              ) : (
                (viewingJob.items || []).map((item, idx) => {
                  const type = (item.type || item.category || "part").toLowerCase();
                  const qty = Number(item.qty) || 1;
                  const unitPrice = Number(item.price ?? item.rate ?? 0);
                  const lineTotal = Number(item.total ?? qty * unitPrice);
                  const code = item.code || item.barcode || item.partCode;

                  return (
                    <div
                      key={item.id || idx}
                      style={{
                        padding: "7px 2px",
                        borderBottom: "1px solid #e5e7eb",
                        fontSize: "13.5px",
                        color: "#111827",
                      }}
                    >
                      <strong>[{type}]</strong> {item.name || item.itemName || "Item"}
                      {code ? ` (${code})` : ""} &times; {qty} = Rs. {lineTotal.toFixed(2)}
                    </div>
                  );
                })
              )}

              <div
                style={{
                  textAlign: "right",
                  fontWeight: 800,
                  fontSize: "15px",
                  marginTop: "12px",
                }}
              >
                Total: Rs.{" "}
                {Number(
                  viewingJob.totalAmount ??
                    viewingJob.total ??
                    calcTotal(viewingJob.items)
                ).toFixed(2)}
              </div>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                onClick={() => setViewingJob(null)}
                style={{
                  background: "#dc2626",
                  color: "#fff",
                  border: "none",
                  borderRadius: "4px",
                  padding: "10px 28px",
                  fontWeight: 800,
                  letterSpacing: "0.5px",
                  cursor: "pointer",
                }}
              >
                EXIT
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Checkout / Payment Modal */}
      {checkoutJob && (
        <div
          onClick={() => !isSavingCheckout && setCheckoutJob(null)}
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 1100,
            padding: "16px",
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                if (document.activeElement !== paidInputRef.current) {
                  e.preventDefault();
                  setPaymentMethod((m) => (m === "cash" ? "card" : "cash"));
                }
              } else if (e.key === "Escape" && !isSavingCheckout) {
                setCheckoutJob(null);
              }
            }}
            style={{
              background: "#fff",
              borderRadius: "10px",
              padding: "22px",
              width: "400px",
              maxWidth: "100%",
              boxShadow: "0 18px 45px rgba(0,0,0,0.35)",
              color: "#111827",
              display: "flex",
              flexDirection: "column",
              gap: "14px",
            }}
          >
            <div style={{ fontSize: "20px", fontWeight: 900, color: "#000" }}>
              මුළු මුදල: Rs. {checkoutTotal.toFixed(2)}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <button
                type="button"
                onClick={() => setPaymentMethod("cash")}
                style={{
                  padding: "12px",
                  borderRadius: "6px",
                  border: paymentMethod === "cash" ? "2px solid #000" : "1px solid #cbd5e1",
                  background: paymentMethod === "cash" ? "#22c55e" : "#4b5563",
                  color: "#fff",
                  fontWeight: 800,
                  fontSize: "15px",
                  cursor: "pointer",
                }}
              >
                💵 Cash {paymentMethod === "cash" ? "◀" : ""}
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod("card")}
                style={{
                  padding: "12px",
                  borderRadius: "6px",
                  border: paymentMethod === "card" ? "2px solid #000" : "1px solid #cbd5e1",
                  background: paymentMethod === "card" ? "#22c55e" : "#4b5563",
                  color: "#fff",
                  fontWeight: 800,
                  fontSize: "15px",
                  cursor: "pointer",
                }}
              >
                💳 Card {paymentMethod === "card" ? "◀" : ""}
              </button>
            </div>

            <div style={{ fontSize: "12px", color: "#374151", textAlign: "center" }}>
              💡 (Use Left/Right keys to change method, Enter to proceed)
            </div>

            <input
              ref={paidInputRef}
              type="number"
              step="0.01"
              placeholder="ගෙවූ මුදල"
              value={paidInput}
              onChange={(e) => setPaidInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleCheckoutConfirm(true);
                }
              }}
              style={{
                width: "100%",
                padding: "11px 12px",
                border: "1px solid #374151",
                borderRadius: "6px",
                fontSize: "16px",
                boxSizing: "border-box",
              }}
            />

            <div style={{ fontSize: "18px", fontWeight: 800, color: "#000" }}>
              ඉතිරි මුදල: {checkoutBalance.toFixed(2)}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
              <button
                type="button"
                disabled={isSavingCheckout}
                onClick={() => handleCheckoutConfirm(true)}
                style={{
                  padding: "12px",
                  background: "#2e7d32",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  fontWeight: 800,
                  fontSize: "15px",
                  cursor: "pointer",
                  opacity: isSavingCheckout ? 0.7 : 1,
                }}
              >
                ඔව් (Print)
              </button>
              <button
                type="button"
                disabled={isSavingCheckout}
                onClick={() => handleCheckoutConfirm(false)}
                style={{
                  padding: "12px",
                  background: "#b71c1c",
                  color: "#fff",
                  border: "none",
                  borderRadius: "6px",
                  fontWeight: 800,
                  fontSize: "15px",
                  cursor: "pointer",
                  opacity: isSavingCheckout ? 0.7 : 1,
                }}
              >
                නැත (Save Only)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div
          style={{
            position: "fixed",
            top: "18px",
            right: "18px",
            zIndex: 9999,
            background: toast.type === "error" ? "#dc2626" : "#15803d",
            color: "#fff",
            padding: "12px 16px",
            borderRadius: "10px",
            boxShadow: "0 12px 28px rgba(0,0,0,0.28)",
            display: "flex",
            alignItems: "center",
            gap: "10px",
            fontSize: "13px",
            fontWeight: 700,
            minWidth: "240px",
            maxWidth: "380px",
          }}
        >
          <span style={{ fontSize: "16px" }}>
            {toast.type === "error" ? "✕" : "✓"}
          </span>
          <span style={{ flex: 1 }}>{toast.text}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            style={{
              background: "transparent",
              border: "none",
              color: "#fff",
              fontSize: "16px",
              cursor: "pointer",
              lineHeight: 1,
              padding: 0,
            }}
          >
            ×
          </button>
        </div>
      )}

      {/* Create / Edit Job Card Modal */}
      {showModal && (
        <div
          onClick={() => setShowModal(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: "16px" }}
        >
          <form
            onSubmit={handleSaveJob}
            onClick={(e) => e.stopPropagation()}
            style={{ background: "#fff", borderRadius: "8px", padding: "20px", width: "640px", maxWidth: "100%", maxHeight: "90vh", overflowY: "auto", display: "flex", flexDirection: "column", gap: "10px" }}
          >
            <h3 style={{ margin: 0 }}>{editingJob ? `Edit ${editingJob.jobNo}` : "New Job Card"}</h3>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
              <input
                ref={(el) => (modalRefs.current[1] = el)}
                placeholder="Vehicle No (e.g. WP CAB-1234)"
                value={form.vehicleNo}
                onChange={(e) => {
                  const cleaned = e.target.value.toUpperCase().replace(/[^A-Z0-9 -]/g, "");
                  setForm((prev) => ({ ...prev, vehicleNo: cleaned }));
                }}
                onKeyDown={(e) => handleModalStepKeyDown(e, 1, 2, 15)}
                style={{ width: "100%", padding: "8px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
              <input
                ref={(el) => (modalRefs.current[2] = el)}
                placeholder="Vehicle Model"
                value={form.vehicleModel}
                onChange={(e) => setForm({ ...form, vehicleModel: e.target.value })}
                onKeyDown={(e) => handleModalStepKeyDown(e, 2, 3, 1)}
                style={{ padding: "8px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
              <input
                ref={(el) => (modalRefs.current[3] = el)}
                placeholder="Customer Name"
                value={form.customerName}
                onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                onKeyDown={(e) => handleModalStepKeyDown(e, 3, 4, 2)}
                style={{ padding: "8px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
              <input
                ref={(el) => (modalRefs.current[4] = el)}
                placeholder="Phone (e.g. 0771234567)"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                onKeyDown={(e) => handleModalStepKeyDown(e, 4, 5, 3)}
                style={{ padding: "8px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
              <input
                ref={(el) => (modalRefs.current[5] = el)}
                type="number"
                placeholder="Mileage (km)"
                value={form.mileage}
                onChange={(e) => setForm({ ...form, mileage: e.target.value })}
                onKeyDown={(e) => handleModalStepKeyDown(e, 5, 6, 4)}
                style={{ padding: "8px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
              <input
                ref={(el) => (modalRefs.current[6] = el)}
                placeholder="Mechanic Name"
                value={form.mechanic}
                onChange={(e) => setForm({ ...form, mechanic: e.target.value })}
                onKeyDown={(e) => handleModalStepKeyDown(e, 6, 7, 5)}
                style={{ padding: "8px", border: "1px solid #9ca3af", borderRadius: "4px" }}
              />
            </div>

            <select
              ref={(el) => (modalRefs.current[7] = el)}
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              onKeyDown={(e) => handleModalStepKeyDown(e, 7, 8, 6)}
              style={{ padding: "8px", border: "1px solid #9ca3af", borderRadius: "4px" }}
            >
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting_parts">Waiting Parts</option>
              <option value="completed">Completed</option>
              {form.status === "delivered" && <option value="delivered">Delivered</option>}
            </select>

            <textarea
              ref={(el) => (modalRefs.current[8] = el)}
              rows={2}
              placeholder="Complaints / Service notes..."
              value={form.complaints}
              onChange={(e) => setForm({ ...form, complaints: e.target.value })}
              onKeyDown={(e) => handleModalStepKeyDown(e, 8, 9, 7)}
              style={{ padding: "8px", border: "1px solid #9ca3af", borderRadius: "4px" }}
            />

            {/* Parts & Labor Builder */}
            <div style={{ border: "1px solid #cbd5e1", borderRadius: "6px", padding: "10px", background: "#f8fafc" }}>
              <style>{`
                .mobile-cam-btn {
                  display: none !important;
                }
                @media (max-width: 768px) {
                  .mobile-cam-btn {
                    display: inline-flex !important;
                    align-items: center;
                    justify-content: center;
                  }
                }
              `}</style>
              <div style={{ fontWeight: 700, fontSize: "13px", marginBottom: "8px" }}>Parts & Labor</div>
              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginBottom: "8px" }}>
                <select
                  ref={(el) => (modalRefs.current[9] = el)}
                  value={itemDraft.type}
                  onChange={(e) => {
                    const nextType = e.target.value;
                    setItemDraft((prev) => ({
                      ...prev,
                      type: nextType,
                      productId: undefined,
                      barcode: "",
                      rackNo: "",
                      cost: 0,
                    }));
                    setShowPartDropdown(false);
                    setShowLaborDropdown(false);
                  }}
                  onKeyDown={(e) => handleModalStepKeyDown(e, 9, 10, 8)}
                  style={{ padding: "7px", border: "1px solid #9ca3af", borderRadius: "4px" }}
                >
                  <option value="part">Part</option>
                  <option value="labor">Labor</option>
                </select>

                <div style={{ position: "relative", flex: 1, minWidth: "180px" }}>
                  <input
                    ref={(el) => (modalRefs.current[10] = el)}
                    placeholder={
                      itemDraft.type === "part"
                        ? "Search spare part (name / UPC / rack)..."
                        : "Search service / labor (name / Sinhala / UPC)..."
                    }
                    value={itemDraft.type === "part" ? partSearch : laborSearch}
                    onFocus={() => {
                      if (itemDraft.type === "part") setShowPartDropdown(true);
                      else setShowLaborDropdown(true);
                    }}
                    onBlur={() => {
                      setTimeout(() => {
                        setShowPartDropdown(false);
                        setShowLaborDropdown(false);
                      }, 150);
                    }}
                    onKeyDown={(e) => handleModalStepKeyDown(e, 10, 11, 9)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setItemDraft((prev) => ({
                        ...prev,
                        name: val,
                        productId: undefined,
                        barcode: "",
                        rackNo: "",
                        cost: 0,
                      }));
                      if (itemDraft.type === "part") {
                        setPartSearch(val);
                        setShowPartDropdown(true);
                      } else {
                        setLaborSearch(val);
                        setShowLaborDropdown(true);
                      }
                    }}
                    style={{ width: "100%", padding: "7px", border: "1px solid #9ca3af", borderRadius: "4px", boxSizing: "border-box" }}
                  />

                  {itemDraft.type === "part" && showPartDropdown && matchingProducts.length > 0 && (
                    <div
                      style={{
                        position: "absolute",
                        top: "100%",
                        left: 0,
                        right: 0,
                        background: "#111827",
                        color: "#ffffff",
                        border: "1px solid #374151",
                        borderRadius: "4px",
                        maxHeight: "200px",
                        overflowY: "auto",
                        zIndex: 50,
                        boxShadow: "0 8px 20px rgba(0,0,0,0.35)",
                      }}
                    >
                      {matchingProducts.map((prod, idx) => (
                        <div
                          key={prod.id}
                          onMouseDown={() => handleSelectProduct(prod)}
                          style={{
                            padding: "7px 10px",
                            cursor: "pointer",
                            borderBottom: "1px solid #1f2937",
                            fontSize: "12px",
                            display: "flex",
                            justifyContent: "space-between",
                            gap: "8px",
                            background: idx === activePartIndex ? "#000000" : "#111827",
                            color: "#ffffff",
                          }}
                        >
                          <div style={{ color: "#ffffff" }}>
                            <b>{prod.item_name_en || prod.item_name_si || prod.upc_code}</b>
                            {prod.item_name_si && prod.item_name_en ? ` — ${prod.item_name_si}` : ""}
                            {prod.upc_code ? ` (${prod.upc_code})` : ""}
                            {prod.rack_no ? ` • Rack: ${prod.rack_no}` : ""}
                          </div>
                          <b style={{ color: "#ffffff" }}>
                            Rs. {Number(prod.our_price ?? prod.price ?? 0).toFixed(0)}
                          </b>
                        </div>
                      ))}
                    </div>
                  )}

                  {itemDraft.type === "labor" && showLaborDropdown && matchingServices.length > 0 && (
                    <div
                      style={{
                        position: "absolute",
                        top: "100%",
                        left: 0,
                        right: 0,
                        background: "#111827",
                        color: "#ffffff",
                        border: "1px solid #374151",
                        borderRadius: "4px",
                        maxHeight: "200px",
                        overflowY: "auto",
                        zIndex: 50,
                        boxShadow: "0 8px 20px rgba(0,0,0,0.35)",
                      }}
                    >
                      {matchingServices.map((srv, idx) => {
                        const en = srv.service_name_en || srv.item_name_en || "";
                        const si = srv.service_name_si || srv.item_name_si || "";
                        const rate = parsePrice(srv.our_price ?? srv.price ?? 0);
                        return (
                          <div
                            key={srv.id}
                            onMouseDown={() => handleSelectService(srv)}
                            style={{
                              padding: "7px 10px",
                              cursor: "pointer",
                              borderBottom: "1px solid #1f2937",
                              fontSize: "12px",
                              display: "flex",
                              justifyContent: "space-between",
                              gap: "8px",
                              background: idx === activeLaborIndex ? "#000000" : "#111827",
                              color: "#ffffff",
                            }}
                          >
                            <div>
                              <b>{en || si || srv.upc_code}</b>
                              {si && en ? ` — ${si}` : ""}
                              {srv.upc_code ? ` (${srv.upc_code})` : ""}
                            </div>
                            <b>Rs. {rate.toFixed(2)}</b>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {itemDraft.type === "part" && (
                  <button
                    type="button"
                    className="mobile-cam-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowScanner(true)}
                    style={{
                      padding: "7px 10px",
                      background: "#2563eb",
                      color: "#fff",
                      border: "none",
                      borderRadius: "4px",
                      fontWeight: 700,
                      cursor: "pointer",
                    }}
                    title="Scan Barcode with Camera"
                    aria-label="Scan Barcode with Camera"
                  >
                    📷
                  </button>
                )}
                <input
                  ref={(el) => (modalRefs.current[11] = el)}
                  type="number"
                  min="1"
                  placeholder="Qty"
                  value={itemDraft.qty}
                  onChange={(e) => setItemDraft({ ...itemDraft, qty: e.target.value })}
                  onKeyDown={(e) => handleModalStepKeyDown(e, 11, 12, 10)}
                  style={{ width: "70px", padding: "7px", border: "1px solid #9ca3af", borderRadius: "4px" }}
                />
                <input
                  ref={(el) => (modalRefs.current[12] = el)}
                  type="number"
                  step="0.01"
                  placeholder="Rate"
                  value={itemDraft.price}
                  onChange={(e) => setItemDraft({ ...itemDraft, price: e.target.value })}
                  onKeyDown={(e) => handleModalStepKeyDown(e, 12, 13, 11)}
                  style={{ width: "100px", padding: "7px", border: "1px solid #9ca3af", borderRadius: "4px" }}
                />
                <button
                  ref={(el) => (modalRefs.current[13] = el)}
                  type="button"
                  onClick={addItemRow}
                  onKeyDown={(e) => handleModalStepKeyDown(e, 13, 14, 12)}
                  style={{ padding: "7px 12px", background: "#111827", color: "#fff", border: "none", borderRadius: "4px", fontWeight: 700, cursor: "pointer" }}
                >
                  Add
                </button>
              </div>

              {form.items.map((it) => (
                <div
                  key={it.id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "13px",
                    padding: "4px 0",
                    borderBottom: "1px solid #e2e8f0",
                    color: "#111827",
                  }}
                >
                  <span style={{ color: "#111827" }}>
                    <b style={{ color: "#000" }}>[{it.type}]</b> {it.name}
                    {it.rackNo ? ` (Rack: ${it.rackNo})` : ""} × {it.qty} = Rs.{" "}
                    {((Number(it.qty) || 0) * (Number(it.price) || 0)).toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => removeItemRow(it.id)}
                    style={{
                      background: "#dc2626",
                      color: "#fff",
                      border: "none",
                      borderRadius: "4px",
                      padding: "2px 8px",
                      cursor: "pointer",
                    }}
                  >
                    ×
                  </button>
                </div>
              ))}

              <div style={{ textAlign: "right", fontWeight: 800, marginTop: "8px", color: "#000000" }}>
                Total: Rs. {calcTotal(form.items).toFixed(2)}
              </div>
            </div>

            <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
              <button
                ref={(el) => (modalRefs.current[14] = el)}
                type="submit"
                onKeyDown={(e) => handleModalStepKeyDown(e, 14, 15, 13)}
                style={{ flex: 1, padding: "10px", background: "#16a34a", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
              >
                Save Job Card
              </button>
              <button
                ref={(el) => (modalRefs.current[15] = el)}
                type="button"
                onClick={() => setShowModal(false)}
                onKeyDown={(e) => handleModalStepKeyDown(e, 15, 1, 14)}
                style={{ padding: "10px 16px", background: "#e5e7eb", border: "none", borderRadius: "6px", fontWeight: 600, cursor: "pointer" }}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Camera Barcode Scanner Modal */}
      {showScanner && (
        <CameraScannerModal
          onClose={() => setShowScanner(false)}
          onScan={(code) => {
            setPartSearch(code);
            setShowPartDropdown(true);
            const found = products.find(
              (p) => String(p.upc_code || "").toLowerCase() === code.toLowerCase()
            );
            if (found) {
              handleSelectProduct(found);
            }
          }}
        />
      )}
    </div>
  );
}