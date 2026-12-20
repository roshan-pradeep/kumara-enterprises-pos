import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  orderBy,
  serverTimestamp,
} from "firebase/firestore";
import { db } from "./firebase"; // ඔයාගේ firebase config path එකට ගැලපෙන ලෙස මාරු කරන්න

const escapeHtml = (str) =>
  String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const STATUS_META = {
  pending: { labelSi: "Pending", labelEn: "Pending", bg: "#fef3c7", color: "#92400e" },
  in_progress: { labelSi: "In Progress", labelEn: "In Progress", bg: "#dbeafe", color: "#1e40af" },
  waiting_parts: { labelSi: "Waiting Parts", labelEn: "Waiting Parts", bg: "#fae8ff", color: "#86198f" },
  completed: { labelSi: "Completed", labelEn: "Completed", bg: "#dcfce7", color: "#166534" },
  delivered: { labelSi: "Delivered", labelEn: "Delivered", bg: "#e5e7eb", color: "#111827" },
};

const FILTER_KEYS = ["all", "pending", "in_progress", "waiting_parts", "completed", "delivered"];

const emptyForm = {
  customerName: "",
  phone: "",
  vehicleNo: "",
  vehicleModel: "",
  mileage: "",
  mechanic: "",
  complaints: "",
  status: "pending",
  items: [], // { id, type: "part" | "labor", productId?, barcode?, rackNo?, name, qty, price }
};

const emptyItemDraft = {
  type: "part",
  productId: undefined,
  barcode: "",
  rackNo: "",
  name: "",
  qty: 1,
  price: "",
};

const generateJobNo = () => {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `JC-${n}`;
};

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

export default function JobCardManager({
  lang = "si",
  showRoundAlert,
  onConvertToBill,
  productsCollection = "products",
}) {
  const [jobs, setJobs] = useState([]);
  const [products, setProducts] = useState([]);
  const [searchText, setSearchText] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  // Create / Edit modal
  const [showModal, setShowModal] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [form, setForm] = useState(emptyForm);

  // Item row draft + spare part search dropdown
  const [itemDraft, setItemDraft] = useState(emptyItemDraft);
  const [partSearch, setPartSearch] = useState("");
  const [showPartDropdown, setShowPartDropdown] = useState(false);
  const [activePartIndex, setActivePartIndex] = useState(0);
  const [services, setServices] = useState([]);
  const [laborSearch, setLaborSearch] = useState("");
  const [showLaborDropdown, setShowLaborDropdown] = useState(false);
  const [activeLaborIndex, setActiveLaborIndex] = useState(0);
  

  // Selected card action menu
  const [selectedJob, setSelectedJob] = useState(null);

  // Page (1) keyboard nav refs: [0]=+ New Job Card, [1]=Search, [2..7]=Filters
  const pageNavRefs = useRef([]);
  // Modal (2) keyboard nav refs: 1..15
  const modalRefs = useRef([]);

  const [toast, setToast] = useState(null); // { type: "success" | "error", text: "" }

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

  // Firestore real-time Products listener (spare parts auto-fill)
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

  // Firestore real-time Services listener (labor auto-fill)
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

  // Page (1) initial focus on "+ New Job Card"
  useEffect(() => {
    if (showModal || selectedJob) return;
    const t = setTimeout(() => {
      pageNavRefs.current[0]?.focus();
    }, 60);
    return () => clearTimeout(t);
  }, [showModal, selectedJob]);

  // Modal (2) initial focus on [1] Vehicle No
  useEffect(() => {
    if (!showModal) return;
    const t = setTimeout(() => {
      modalRefs.current[1]?.focus();
    }, 60);
    return () => clearTimeout(t);
  }, [showModal]);

  const calcTotal = (items = []) =>
    items.reduce((sum, it) => sum + (Number(it.qty) || 0) * (Number(it.price) || 0), 0);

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

    setItemDraft((prev) => ({
      ...prev,
      type: "part",
      productId: prod.id,
      barcode: prod.upc_code || "",
      rackNo: prod.rack_no || "",
      name: label,
      price: unitPrice,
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
    setShowPartDropdown(false);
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
    setShowPartDropdown(false);
    setShowModal(true);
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
        },
      ],
    }));
    setItemDraft(emptyItemDraft);
    setPartSearch("");
    setShowPartDropdown(false);
    setTimeout(() => focusModalStep(10), 20);
  };

  const removeItemRow = (id) => {
    setForm((prev) => ({
      ...prev,
      items: prev.items.filter((it) => it.id !== id),
    }));
  };
const handlePrintJobCard = (job) => {
  const items = Array.isArray(job.items) ? job.items : [];
  const partItems = items.filter((it) => it?.type !== "labor");

  const totalAmount = items.reduce(
    (sum, it) => sum + (Number(it.qty) || 0) * (Number(it.price) || 0),
    0
  );
  const partCount = partItems.length;
  const partQtyTotal = partItems.reduce(
    (sum, it) => sum + (Number(it.qty) || 0),
    0
  );

  const rowsHtml = items
    .map((it, i) => {
      const qty = Number(it.qty) || 0;
      const rate = Number(it.price) || 0;
      const amt = qty * rate;
      return `
        <tr>
          <td>${i + 1}</td>
          <td>${it.type === "labor" ? "Labor" : "Part"}</td>
          <td>${it.name || ""}${it.rackNo ? ` <small>(Rack: ${it.rackNo})</small>` : ""}</td>
          <td class="num">${qty}</td>
          <td class="num">${rate.toFixed(2)}</td>
          <td class="num">${amt.toFixed(2)}</td>
        </tr>
      `;
    })
    .join("");

  const win = window.open("", "_blank", "width=460,height=740");
  if (!win) return;

  win.document.write(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <title>Job Card - ${job.jobNo || ""}</title>
        <style>
          @page { size: 80mm auto; margin: 2mm 2mm 2mm 6mm; }
          body {
            font-family: Arial, sans-serif;
            width: 74mm;
            margin: 0 0 0 auto;
            padding: 6px 8px 6px 14px;
            box-sizing: border-box;
            color: #111;
            font-size: 11.5px;
          }
          .center { text-align: center; }
          .logo { max-width: 105px; height: auto; display: block; margin: 0 auto 4px; }
          .brand-en { font-weight: 800; font-size: 14.5px; letter-spacing: 0.5px; }
          .brand-si { font-size: 14.5px; font-weight: 700; margin-top: 2px; }
          .muted { font-size: 10.5px; color: #333; }
          .hr { border-top: 1px dashed #000; margin: 7px 0; }
          .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 3px 6px; font-size: 10.5px; }
          table { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 10.5px; table-layout: fixed; }
          th, td { border-bottom: 1px solid #d1d5db; padding: 4px 2px; vertical-align: top; word-wrap: break-word; }
          th { text-align: left; border-top: 1px solid #000; border-bottom: 1px solid #000; }
          .num { text-align: right; white-space: nowrap; }
          .total { text-align: right; font-weight: 800; font-size: 12.5px; margin-top: 8px; }
          .count-box { border: 1px solid #000; padding: 5px 8px; text-align: center; font-weight: 700; margin: 8px 0; font-size: 11px; }
          .footer { text-align: center; margin-top: 10px; font-size: 10.5px; }
          @media print {
            body { width: 74mm; margin: 0 0 0 auto; padding: 0 4px 0 12px; }
          }
        </style>
      </head>
      <body>
        <div class="center">
          <img class="logo" src="/logo.png" alt="Kumara Enterprises" onerror="this.style.display='none'" />
          <div class="brand-en">KUMARA ENTERPRISES</div>
          <div class="brand-si">කුමාර එන්ටර්ප්‍රයිසස්</div>
          <div class="muted">මිරිස්වත්ත, බෙන්තොට</div>
          <div class="muted">077-4231250</div>
        </div>

        <div class="hr"></div>
        <div style="font-weight:800; font-size:12.5px;">SERVICE JOB CARD — ${job.jobNo || ""}</div>
        <div style="font-size:10.5px; margin-bottom:5px;">Status: <b>${job.status || "Pending"}</b></div>

        <div class="meta-grid">
          <div><b>Vehicle No:</b> ${job.vehicleNo || "-"}</div>
          <div><b>Model:</b> ${job.model || job.vehicleModel || "-"}</div>
          <div><b>Customer:</b> ${job.customerName || "-"}</div>
          <div><b>Phone:</b> ${job.phone || "-"}</div>
          <div><b>Mileage:</b> ${job.mileage ? `${job.mileage} km` : "-"}</div>
          <div><b>Mechanic:</b> ${job.mechanic || "-"}</div>
        </div>

       <div style="margin-top:6px; font-size:10.5px; color:#000;">
  <b>Complaints / Work Notes:</b>
  <div>${job.complaints || job.notes || job.workNotes || "-"}</div>
</div>

        <table>
          <thead>
            <tr>
              <th style="width:8%;">#</th>
              <th style="width:14%;">Type</th>
              <th style="width:34%;">Desc</th>
              <th class="num" style="width:10%;">Qty</th>
              <th class="num" style="width:16%;">Rate</th>
              <th class="num" style="width:18%;">Amt</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="total">Total: Rs. ${totalAmount.toFixed(2)}</div>
       <div class="count-box">භාණ්ඩ ගණන : ${partCount}</div>

        <div class="hr"></div>
        <div class="footer">
          <div style="font-weight:700; font-size:11.5px;">ස්තූතියි. නැවත එන්න</div>
          <div class="muted" style="margin-top:3px;">POS SYSTEM by @ Layer.lk 0768930288.</div>
        </div>

        <script>
          window.onload = () => { setTimeout(() => { window.print(); window.close(); }, 200); };
        </script>
      </body>
    </html>
  `);
  win.document.close();
};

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
      const cleanPayload = sanitizeForFirestore(payload);

      if (editingJob) {
        await updateDoc(doc(db, "jobCards", editingJob.id), cleanPayload);
        notify("success", "Job Card update වුණා!", "Job Card updated!");
      } else {
        await addDoc(collection(db, "jobCards"), {
          ...cleanPayload,
          jobNo: generateJobNo(),
          createdAt: serverTimestamp(),
        });
        notify("success", "Job Card save වුණා!", "Job Card created!");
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
      await updateDoc(doc(db, "jobCards", job.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      notify("success", "Status update වුණා!", "Status updated!");
    } catch (err) {
      console.error("Status error:", err);
      notify("error", "Status update කරන්න බැරි වුණා!", "Failed to update status!");
    }
  };

  const handleDeleteJob = async (job) => {
    setSelectedJob(null);
    try {
      await deleteDoc(doc(db, "jobCards", job.id));
      notify("success", "Job Card delete වුණා!", "Job Card deleted!");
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

  const printJobCard = (job) => {
    setSelectedJob(null);
    const win = window.open("", "_blank", "width=800,height=700");
    if (!win) {
      notify("warning", "Popup block වෙලා — allow කරන්න!", "Popup blocked! Please allow popups.");
      return;
    }

    const rowsHtml = (job.items || [])
      .map(
        (it, idx) => `
          <tr>
            <td>${idx + 1}</td>
            <td>${escapeHtml(it.type === "labor" ? "Labor" : "Part")}</td>
            <td>${escapeHtml(it.name)}${it.rackNo ? ` (Rack: ${escapeHtml(it.rackNo)})` : ""}</td>
            <td style="text-align:right;">${Number(it.qty || 0)}</td>
            <td style="text-align:right;">${Number(it.price || 0).toFixed(2)}</td>
            <td style="text-align:right;">${((Number(it.qty) || 0) * (Number(it.price) || 0)).toFixed(2)}</td>
          </tr>
        `
      )
      .join("");

    win.document.open();
    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Job Card - ${escapeHtml(job.jobNo || "")}</title>
          <style>
            body { font-family: Arial, sans-serif; margin: 20px; color: #111827; }
            h2 { margin: 0 0 6px 0; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 18px; margin: 14px 0; font-size: 13px; }
            table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 13px; }
            th, td { border: 1px solid #cbd5e1; padding: 6px 8px; }
            th { background: #f1f5f9; text-align: left; }
            .total { text-align: right; font-size: 16px; font-weight: 800; margin-top: 14px; }
          </style>
        </head>
        <body>
          <h2>SERVICE JOB CARD — ${escapeHtml(job.jobNo || "")}</h2>
          <div>Status: <b>${escapeHtml(STATUS_META[job.status]?.labelEn || job.status)}</b></div>
          <div class="grid">
            <div><b>Vehicle No:</b> ${escapeHtml(job.vehicleNo || "-")}</div>
            <div><b>Model:</b> ${escapeHtml(job.vehicleModel || "-")}</div>
            <div><b>Customer:</b> ${escapeHtml(job.customerName || "-")}</div>
            <div><b>Phone:</b> ${escapeHtml(job.phone || "-")}</div>
            <div><b>Mileage:</b> ${escapeHtml(job.mileage ?? 0)} km</div>
            <div><b>Mechanic:</b> ${escapeHtml(job.mechanic || "-")}</div>
          </div>
          <div><b>Complaints / Work Notes:</b><br/>${escapeHtml(job.complaints || "-")}</div>
          <table>
            <thead>
              <tr>
                <th>#</th><th>Type</th><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th>
              </tr>
            </thead>
            <tbody>${rowsHtml || `<tr><td colspan="6" style="text-align:center;">No items</td></tr>`}</tbody>
          </table>
          <div class="total">Total: Rs. ${Number(job.totalAmount || 0).toFixed(2)}</div>
          <script>window.onload = () => setTimeout(() => window.print(), 200);</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  // Page (1) Arrow + Enter navigation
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

  // Modal (2) Arrow + Enter navigation (1 -> 15)
  const handleModalStepKeyDown = (e, step, nextStep, prevStep) => {
    if (e.key === "Escape") {
      e.preventDefault();
      setShowModal(false);
      return;
    }

    if (step === 10 && showPartDropdown && matchingProducts.length > 0) {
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

    const isSelect = e.currentTarget.tagName === "SELECT";
    const isTextarea = e.currentTarget.tagName === "TEXTAREA";

   if (e.key === "Enter") {
  if (isTextarea && e.shiftKey) return; // Shift+Enter = new line in textarea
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

      {/* Search + Status Filter */}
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

      {/* Cards Grid */}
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
            <div style={{ fontWeight: 800, textAlign: "center" }}>
              {selectedJob.jobNo} — {selectedJob.vehicleNo}
            </div>
            <button onClick={() => openEdit(selectedJob)} style={{ padding: "10px", background: "#2563eb", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}>
              Edit / Add Parts & Labor
            </button>
            <button onClick={() => handleQuickStatus(selectedJob, "completed")} style={{ padding: "10px", background: "#16a34a", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}>
              Mark Completed
            </button>
            <button onClick={() => openWhatsApp(selectedJob)} style={{ padding: "10px", background: "#059669", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}>
              Send WhatsApp Update
            </button>
            <button
  onClick={() => {
    const jobToPrint = selectedJob;
    setSelectedJob(null);
    handlePrintJobCard(jobToPrint);
  }}
  style={{ padding: "10px", background: "#111827", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}
>
  Print Job Card
</button>
            {typeof onConvertToBill === "function" && (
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
            <button onClick={() => handleDeleteJob(selectedJob)} style={{ padding: "10px", background: "#dc2626", color: "#fff", border: "none", borderRadius: "6px", fontWeight: 700, cursor: "pointer" }}>
              Delete
            </button>
            <button onClick={() => setSelectedJob(null)} style={{ padding: "8px", background: "#e5e7eb", border: "none", borderRadius: "6px", fontWeight: 600, cursor: "pointer" }}>
              Cancel
            </button>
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
      {/* Create / Edit Job Card Modal (Order 1 -> 15) */}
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
              const cleaned = e.target.value
             .toUpperCase()
             .replace(/[^A-Z0-9 -]/g, "");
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
              <option value="delivered">Delivered</option>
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

            {/* Parts & Labor Builder (9 -> 13) */}
            <div style={{ border: "1px solid #cbd5e1", borderRadius: "6px", padding: "10px", background: "#f8fafc" }}>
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
                    }));
                    setShowPartDropdown(false);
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
      background: "#111827", // black/dark background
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
      background: "#111827", // black/dark background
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
          background: idx === activePartIndex ? "#000000" : "#111827",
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
    </div>
  );
}