import { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { db } from "./firebase";
import { collection, query, where, getDocs, getDoc,setDoc, addDoc, doc, updateDoc, increment } from "firebase/firestore";
import { useAuth } from "./AuthContext";
import { showRoundAlert } from "./alerts"; // path එක ඔයාගේ folder structure එකට අනුව adjust කරගන්න
import ItemReturnModal from "./components/ItemReturnModal";
import ServicePriceModal from "./ServicePriceModal";
import CameraScannerModal from "./CameraScannerModal";



function Billing() {
  const { cashier } = useAuth();
  const isDarkMode = false; // Hamawelawama light mode eken open wenna
  
  // States - විවිධ දත්ත රඳවා තබා ගැනීමට
  const [barcode, setBarcode] = useState("");                     
  const [cart, setCart] = useState([]);                      
  const [showModal, setShowModal] = useState(false);       
  const [payment, setPayment] = useState({ 
    cash: 0, 
    cardType: "Credit", 
    bankName: "", 
    cardLast4: "" 
  });    
  const [paymentMethod, setPaymentMethod] = useState("Cash"); 
  const [lang, setLang] = useState("si");                     
  
  // Bill Search සඳහා අවශ්‍ය states
  const [searchedBill, setSearchedBill] = useState(null);
  const [searchBillNo, setSearchBillNo] = useState('');
  const [searchMode, setSearchMode] = useState(false);     
  const [searchFocusStep, setSearchFocusStep] = useState(0);
  const [allProducts, setAllProducts] = useState([]);
  const [searchedBillData, setSearchedBillData] = useState(null);

  // Modal සහ Bank dropdown සඳහා states
  const [modalStep, setModalStep] = useState(0); 
  const [showBankDropdown, setShowBankDropdown] = useState(false);
  const [bankSelectedIndex, setBankSelectedIndex] = useState(0);
  const [yesNoSelection, setYesNoSelection] = useState('yes'); 

  // Refs - කීබෝඩ් නავიගේෂන් සහ ෆෝකස් කිරීමට
  const searchInputRef = useRef(null);
  const searchBtnRef = useRef(null);
  const exitBtnRef = useRef(null);

  const [suggestions, setSuggestions] = useState([]);       
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestionIndex, setSuggestionIndex] = useState(0);
  const suggestionListRef = useRef(null);
  const [isDuplicate, setIsDuplicate] = useState(false);
  const [errorMsg, setErrorMsg] = useState(""); // ඊමේල් හෝ අයිතම නැති විට පෙන්වන මැසේජ් එක සඳහා
     // හෝල්ඩ් කරපු බිල්ස් (Held Bills) ගබඩා කර තබා ගැනීමට ස්ටේට් එක
  const [heldBills, setHeldBills] = useState([]);
     // හෝල්ඩ් කළ බිල්ස් ලැයිස්තුව පෙන්වන මොඩල් එක විවෘත කිරීමට/වසා දැමීමට
  const [showHeldModal, setShowHeldModal] = useState(false);
  // Held Bills modal එකේ දැනට Arrow keys වලින් තෝරගෙන ඉන්න බිල් එකේ Index එක (0, 1, 2...)
  const [selectedIndex, setSelectedIndex] = useState(0);

  const [showCreditBox, setShowCreditBox] = useState(false);
const [creditPriceInput, setCreditPriceInput] = useState("");
const [creditCustomerId, setCreditCustomerId] = useState("");
const [pendingPrintFlag, setPendingPrintFlag] = useState(false);
const [savingCredit, setSavingCredit] = useState(false);
const creditCustomerIdRef = useRef(null);
const creditSaveBtnRef = useRef(null);
const creditExitBtnRef = useRef(null);
const [creditFocusedBtn, setCreditFocusedBtn] = useState("save"); // "save" | "exit"
const [printReceiptData, setPrintReceiptData] = useState(null);
// රිසිට්පතේ මෙම බිල්පතේ ණය සහ මුළු ණය පෙන්වීමට අවශ්‍ය states
const [receiptBillCredit, setReceiptBillCredit] = useState(0);
const [receiptTotalCredit, setReceiptTotalCredit] = useState(0);
const [showReceiptCreditSummary, setShowReceiptCreditSummary] = useState(false);
const [activeModalField, setActiveModalField] = useState(null);
const [cashMethodSelected, setCashMethodSelected] = useState(false);
const [selectedCreditBtn, setSelectedCreditBtn] = useState(null);
const [isReturnModalOpen, setIsReturnModalOpen] = useState(false);
const [vehicleNo, setVehicleNo] = useState("");
const vehicleInputRef = useRef(null);
const SHOW_MRP_AND_SAVINGS = false;
const [serviceItems, setServiceItems] = useState([]);
const [isServiceModalOpen, setIsServiceModalOpen] = useState(false);


  

  // ප්‍රධාන බැංකු ලැයිස්තුව
  const popularBanks = [
    "Commercial Bank",
    "BOC (Bank of Ceylon)",
    "Peoples Bank",
    "Hatton National Bank (HNB)",
    "Sampath Bank",
    "DFCC Bank",
    "NSB",
    "NDB",
    "Nation Trust Bank",
  ];

  const fontSize = 16;                                      
  const barcodeInputRef = useRef(null);  
  const cashInputRef = useRef(null);                     
  const inputRefs = useRef({});   
  const [showScanner, setShowScanner] = useState(false);
  
  const [isMobile, setIsMobile] = useState(() =>
  typeof window !== "undefined" ? window.innerWidth <= 768 : false
);

useEffect(() => {
  const onResize = () => setIsMobile(window.innerWidth <= 768);
  window.addEventListener("resize", onResize);
  return () => window.removeEventListener("resize", onResize);
}, []);

  
  // 🌟 කස්ටමර්ගේ ෆෝන් එක සහ නම සේව් කරගන්න States දෙක
const [phone, setPhone] = useState("");


const phoneInputRef = useRef(null);
const nameInputRef = useRef(null);

// මොඩල් එක ඕපන් වුණ ගමන් කරසරය aniwaryenma Customer Phone එකට යාම සඳහා
useEffect(() => {
  if (showModal) {
    setTimeout(() => {
      if (phoneInputRef.current) {
        phoneInputRef.current.focus();
      }
    }, 50);
  }
}, [showModal]);





  // ඊළඟ නිදහස් බිල් අංකය සෙවීම (මෙතැනට billNo එක කිසිසේත්ම සම්බන්ධ නොකරයි)
  const getNextBillNo = useCallback(() => {
    const saved = localStorage.getItem("lastBillNo");
    const lastSavedNo = saved ? parseInt(saved, 10) : 1000;

    // හෝල්ඩ් කර ඇති බිල් අංක ලබා ගැනීම
    const heldNumbers = heldBills.map((b) => b.billNumber);

    // සේව් වුණු අංකය සහ Hold අංක අතුරින් ලොකුම අංකය සෙවීම
    const maxNo = Math.max(lastSavedNo, ...heldNumbers, 1000);

    return maxNo + 1;
  }, [heldBills]);


  const [billNo, setBillNo] = useState(getNextBillNo);

  const date = useMemo(() => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}/${month}/${day}`;
}, []);

  const time = useMemo(() => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), []);
 
  const suggestionItemRefs = useRef({});

  useEffect(() => {
    if (showSuggestions && suggestionItemRefs.current[suggestionIndex]) {
      suggestionItemRefs.current[suggestionIndex].scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [suggestionIndex, showSuggestions]);


  useEffect(() => {
  const fetchAllProducts = async () => {
    try {
      const querySnapshot = await getDocs(collection(db, "products"));
      const productsList = querySnapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setAllProducts(productsList);
    } catch (error) {
      console.error("Error fetching products:", error);
    }
  };
  fetchAllProducts();
}, []);


 // -----------------------------------------------------------------
  // Singlish, Sinhala, English, Keywords සහ Barcode මඟින් Real-time සෙවීම (Starts with හරියටම ක්‍රියාත්මක වන පරිදි)
  // -----------------------------------------------------------------
  const handleBarcodeChange = (e) => {
    const val = e.target.value.toLowerCase().trim();
    setBarcode(val);

    if (val.length > 0) {
      const itemsMap = new Map();

      // ඩේටාබේස් එකට යන්නේ නැහැ, මෙන්න මෙතනදී බ්‍රව්සර් එක ඇතුළීම ක්ෂණිකව ෆිල්ටර් වෙනවා
      allProducts.forEach((data) => {
        const upc = (data.upc_code || "").toLowerCase();
        const nameSi = (data.item_name_si || "").toLowerCase();
        const nameEn = (data.item_name_en || "").toLowerCase();
        
        const isUpcMatch = upc.startsWith(val);
        const isSiMatch = nameSi.startsWith(val);
        const isEnMatch = nameEn.startsWith(val);
        
        let isKeywordMatch = false;
        if (data.keywords) {
          if (Array.isArray(data.keywords)) {
            isKeywordMatch = data.keywords.some(kw => kw.toLowerCase().trim().startsWith(val));
          } else if (typeof data.keywords === 'string') {
            isKeywordMatch = data.keywords.toLowerCase().trim().startsWith(val);
          }
        }

        if (isUpcMatch || isSiMatch || isEnMatch || isKeywordMatch) {
          itemsMap.set(data.id, data);
        }
      });

      const items = Array.from(itemsMap.values());
      setSuggestions(items.slice(0, 5));
      setShowSuggestions(items.length > 0);
      setSuggestionIndex(0);

    } else {
      setSuggestions([]);
      setShowSuggestions(false);
    }
  };

  // ඩ්‍රොප්ඩවුන් එකෙන් අයිටම් එකක් තෝරාගත් විට
  const selectSuggestedItem = (product) => {
    setCart(prevCart => {
      let newCart = [...prevCart];
      const existingIndex = newCart.findIndex(item => item.upc === product.upc_code);
      
      if (existingIndex > -1) {
        newCart[existingIndex] = {
          ...newCart[existingIndex],
          qty: newCart[existingIndex].qty + 1
        };
      } else {
        newCart.push({ 
          id: product.id, 
          upc: product.upc_code || "",
          nameSi: product.item_name_si || "", 
          nameEn: product.item_name_en || "", 
          mktPrice: parseFloat(product.price || product.mktPrice || 0), 
          ourPrice: parseFloat(product.ourPrice || product.our_price || product.wholesale_price || 0),
          cost: parseFloat(product.cost || product.buyingPrice || product.purchasePrice || product.cost_price || 0), // 🌟 මෙය එකතු කරන්න
          qty: 1
        });
      }

      const indexToFocus = existingIndex > -1 ? existingIndex : newCart.length - 1;
      setTimeout(() => {
        if (inputRefs.current[indexToFocus]?.qty) {
          inputRefs.current[indexToFocus].qty.focus();
          inputRefs.current[indexToFocus].qty.select();
        }
      }, 100);

      return newCart;
    });

    setBarcode("");
    setShowSuggestions(false);
    setSuggestions([]);
  };


  
 // බිල් එක Clear කිරීම (Ctrl + C)
  const clearBill = useCallback(() => {
    setCart([]);
    setServiceItems([]);
    setSearchedBill(false);
    setSearchedBillData(null);

    // පරණ search අංකයෙන් මිදී, නිවැරදිම ඊළඟ unassigned අංකයට පැමිණේ
    const nextNo = getNextBillNo();
    setBillNo(nextNo);

    setPaymentMethod("Cash");
    setPayment({ cash: "", cardType: "Credit", bankName: "", cardLast4: "" });
    setErrorMsg("");

    setTimeout(() => {
      if (barcodeInputRef.current) barcodeInputRef.current.focus();
    }, 100);
  }, [getNextBillNo]);




  // බිල් එක Hold කිරීම
  const handleHoldBill = useCallback(() => {
    if (cart.length === 0) {
      showRoundAlert(
        "warning",
        "හෝල්ඩ් කිරීමට කාට් එකේ අයිතම කිසිවක් නැත!"
      );
      return;
    }

    const newHeldBill = {
      id: Date.now(),
      billNumber: billNo,
      time: new Date().toLocaleTimeString(),
      cartItems: [...cart],
    };

    const updatedHeldBills = [...heldBills, newHeldBill];
    setHeldBills(updatedHeldBills);
    setCart([]);
    setSearchedBill(false);
    setSearchedBillData(null);

    // අලුතින් Hold කළ අංකයද එකතු කර ඊළඟ ලොකුම අංකය + 1 සෙට් කරයි
    const saved = localStorage.getItem("lastBillNo");
    const lastSavedNo = saved ? parseInt(saved, 10) : 1000;
    const heldNumbers = updatedHeldBills.map((b) => b.billNumber);
    const maxNo = Math.max(lastSavedNo, ...heldNumbers, 1000);

    setBillNo(maxNo + 1);
showRoundAlert("success", "බිල්පත සාර්ථකව Hold කරන ලදී!");
  }, [cart, billNo, heldBills]);

  // Hold බිල් එක නැවත Resume කිරීම
  const handleResumeBill = useCallback((heldBill) => {
    setCart(heldBill.cartItems);
    setBillNo(heldBill.billNumber); // Hold කරද්දී තිබුණු පරණ අංකයම Screen එකට ගනී
    
    setHeldBills((prev) => prev.filter((b) => b.id !== heldBill.id));
    setShowHeldModal(false);
showRoundAlert("success", "බිල්පත නැවත ලබාගන්නා ලදී!");
  }, []);
  

 // ඊළඟ බිල්පතට යාම හෝ පේමන්ට් මොඩල් එක විවෘත කිරීම
  const handleNextBill = useCallback(() => {
    const hasItems = Array.isArray(cart) && cart.length > 0;
    const hasServices = Array.isArray(serviceItems) && serviceItems.length > 0;

    // අමතර කොටස් (cart) සහ සේවා සැපයීම (serviceItems) දෙකම හිස් නම් පමණක් නවත්වයි
    if (!hasItems && !hasServices) {
      showRoundAlert(
        "warning",
        lang === "si"
          ? "කරුණාකර මුලින්ම බිල්පතට අයිතම (Items) හෝ සේවා (Services) එකතු කරන්න!"
          : "Please add at least one item or service to the bill first!"
      );
      return;
    }

    // දෙකෙන් එකක් හෝ දෙකම තියෙනවා නම් පේමන්ට් මොඩල් එක විවෘත කරයි
    setShowModal(true);
    setModalStep(-1);
  }, [cart, serviceItems, lang]);
  

// කලින් ගැසූ බිල් සෙවීම
const handleBillSearch = async () => {
  if (!searchBillNo) {
    showRoundAlert(
      "warning",
      lang === "si"
        ? "කරුණාකර බිල් අංකයක් ඇතුළත් කරන්න!"
        : "Please enter a bill number!"
    );
    return;
  }
  try {
    const q = query(
      collection(db, "bills"),
      where("bill_no", "==", parseInt(searchBillNo, 10))
    );
    const querySnapshot = await getDocs(q);

    if (!querySnapshot.empty) {
      const billData = querySnapshot.docs[0].data();

      const billTotal = Number(billData.total ?? billData.total_amount ?? 0);
      const creditAmt = Number(billData.credit_amount ?? billData.creditAmount ?? 0);
      const savedCash = Number(billData.cash_given ?? billData.cashGiven ?? 0);

      // Full pay කරපු බිල් එකක් නම් (creditAmt === 0), cash එක billTotal විදිහට තියන්න
      const effectiveCash =
        creditAmt > 0
          ? savedCash
          : savedCash >= billTotal
          ? savedCash
          : billTotal;

      const phoneVal =
        billData.customerPhone ||
        billData.customer_phone ||
        billData.phone ||
        billData.customer_id ||
        "";

      setCart(billData.items || []);
      setServiceItems(billData.serviceItems || billData.services || []);

      if (typeof setCustomerPhone === "function") {
        setCustomerPhone(phoneVal);
      }

      if (typeof setPointsEarned === "function") {
        setPointsEarned(
          Number(billData.pointsEarned ?? billData.points_earned ?? 0)
        );
      }
      if (typeof setCustomerPoints === "function") {
        setCustomerPoints(
          Number(
            billData.totalPoints ??
              billData.total_points ??
              billData.customerPoints ??
              0
          )
        );
      }

      setBillNo(billData.bill_no);
      setPaymentMethod(billData.paymentType || "Cash");
      setPayment({
        cash: effectiveCash,
        cardType: billData.cardDetails?.type || "Credit",
        bankName: billData.cardDetails?.bank || "",
        cardLast4: billData.cardDetails?.last4 || "",
      });

      // Credit summary එකත් searched bill එකට අනුව reset/set කරන්න
      if (typeof setReceiptBillCredit === "function") {
        setReceiptBillCredit(creditAmt);
      }
      if (typeof setShowReceiptCreditSummary === "function") {
        setShowReceiptCreditSummary(creditAmt > 0);
      }

      setSearchedBillData({
        ...billData,
        customerPhone: phoneVal,
        cash_given: effectiveCash,
      });
      setSearchedBill(true);

      setSearchMode(false);
      setSearchBillNo("");
      setSearchFocusStep(0);
    } else {
      showRoundAlert(
        "error",
        lang === "si" ? "එම බිල් අංකය හමු නොවීය!" : "Bill not found!"
      );
    }
  } catch (error) {
    console.error("Error searching bill:", error);
    showRoundAlert(
      "error",
      lang === "si"
        ? "බිල්පත සෙවීමේදී දෝෂයක් ඇති විය!"
        : "Error searching bill!"
    );
  }
};
     

  // අයිටමයක් ඉවත් කිරීම
  const removeItem = useCallback((index) => {
    setCart(prevCart => {
      const newCart = prevCart.filter((_, i) => i !== index);
      setTimeout(() => {
        if (newCart.length > 0) {
          const nextIndex = index > 0 ? index - 1 : 0;
          if (inputRefs.current[nextIndex]?.qty) {
            inputRefs.current[nextIndex].qty.focus();
            inputRefs.current[nextIndex].qty.select();
          }
        } else {
          if (barcodeInputRef.current) barcodeInputRef.current.focus();
        }
      }, 100);
      return newCart;
    });
  }, []);

 // අයිටම් එකක ප්‍රමාණය හෝ මිල වෙනස් කිරීම
  const updateItemField = (index, field, value) => {
    // **සර්ච් කළ බිල් එකක් නම් කිසිම වෙනස්කමක් කරන්න දෙන්නේ නැත (Read-Only ආරක්ෂාව)**
    if (searchedBill) return;

    setCart(prevCart => {
      const newCart = [...prevCart];
      if (field === 'qty') {
        const val = parseFloat(value);
        if (val === 0 || isNaN(val)) {
          removeItem(index);
          return prevCart;
        }
        newCart[index].qty = val;
      } else if (field === 'mktPrice') {
        newCart[index].mktPrice = Math.max(0, parseFloat(value) || 0);
      } else if (field === 'ourPrice') {
        newCart[index].ourPrice = Math.max(0, parseFloat(value) || 0);
      }
      return newCart;
    });
  };

  // බාර්කෝඩ් එක මඟින් භාණ්ඩ සෙවීම සහ කරත්තයට එකතු කිරීම
  const handleSearch = async (e) => {
    if (e.key === 'ArrowDown') {
      if (cart.length > 0 && inputRefs.current[0]?.qty) {
        e.preventDefault();
        inputRefs.current[0].qty.focus();
        inputRefs.current[0].qty.select();
      }
      return;
    }

    if (e.key === "Enter" && barcode.trim() !== "") {
      try {
        const q = query(collection(db, "products"), where("upc_code", "==", barcode.trim()));
        const querySnapshot = await getDocs(q);
        
        if (!querySnapshot.empty) {
          const productDoc = querySnapshot.docs[0];
          const product = productDoc.data();
          
          setCart(prevCart => {
            let newCart = [...prevCart];
            const existingIndex = newCart.findIndex(item => item.upc === barcode.trim());
            
            if (existingIndex > -1) {
              newCart[existingIndex] = {
                ...newCart[existingIndex],
                qty: newCart[existingIndex].qty + 1
              };
            } else {
             newCart.push({ 
                id: productDoc.id, 
                upc: barcode.trim(),
                nameSi: product.item_name_si || "", 
                nameEn: product.item_name_en || "", 
                mktPrice: parseFloat(product.price || product.mktPrice || 0), 
                ourPrice: parseFloat(product.ourPrice || product.our_price || product.wholesale_price || 0),
                cost: parseFloat(product.cost || product.buyingPrice || product.purchasePrice || product.cost_price || 0), // 🌟 මෙය එකතු කරන්න
                qty: 1
              });
            }

            const indexToFocus = existingIndex > -1 ? existingIndex : newCart.length - 1;
            setTimeout(() => {
              if (inputRefs.current[indexToFocus]?.qty) {
                inputRefs.current[indexToFocus].qty.focus();
                inputRefs.current[indexToFocus].qty.select();
              }
            }, 100);

            return newCart;
          });

         setBarcode("");
        } else {
          showRoundAlert(
            "error",
            lang === "si" ? "භාණ්ඩය හමු නොවීය!" : "Product not found!"
          );
          setBarcode("");
        }
      } catch (err) {
        console.error("Product search error:", err);
        showRoundAlert(
          "error",
          lang === "si"
            ? "භාණ්ඩය සෙවීමේදී දෝෂයක් ඇති විය!"
            : "Error searching product!"
        );
      }
    }
  };

  // බිල් මේසය (Table) ඇතුළේ කීබෝඩ් එකෙන් වැඩ කිරීමට
  const handleTableKeyDown = (e, i, field) => {
    if (e.key === 'Delete') {
      e.preventDefault();
      removeItem(i);
      return;
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      barcodeInputRef.current.focus();
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (i > 0) {
        if (inputRefs.current[i - 1]?.[field]) {
          inputRefs.current[i - 1][field].focus();
          inputRefs.current[i - 1][field].select();
        }
      } else {
        if (barcodeInputRef.current) barcodeInputRef.current.focus();
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (i < cart.length - 1) {
        if (inputRefs.current[i + 1]?.[field]) {
          inputRefs.current[i + 1][field].focus();
          inputRefs.current[i + 1][field].select();
        }
      }
      return;
    }

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (field === 'ourPrice') {
        if (inputRefs.current[i]?.mktPrice) {
          inputRefs.current[i].mktPrice.focus();
          inputRefs.current[i].mktPrice.select();
        }
      } else if (field === 'mktPrice') {
        if (inputRefs.current[i]?.qty) {
          inputRefs.current[i].qty.focus();
          inputRefs.current[i].qty.select();
        }
      } else if (field === 'qty' && i > 0) {
        if (inputRefs.current[i - 1]?.ourPrice) {
          inputRefs.current[i - 1].ourPrice.focus();
          inputRefs.current[i - 1].ourPrice.select();
        }
      }
      return;
    }

    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (field === 'qty') {
        if (inputRefs.current[i]?.mktPrice) {
          inputRefs.current[i].mktPrice.focus();
          inputRefs.current[i].mktPrice.select();
        }
      } else if (field === 'mktPrice') {
        if (inputRefs.current[i]?.ourPrice) {
          inputRefs.current[i].ourPrice.focus();
          inputRefs.current[i].ourPrice.select();
        }
      } else if (field === 'ourPrice' && i < cart.length - 1) {
        if (inputRefs.current[i + 1]?.qty) {
          inputRefs.current[i + 1][field].focus();
          inputRefs.current[i + 1][field].select();
        }
      }
      return;
    }
  };


// 🌟 1. Loyalty Redemption සඳහා අවශ්‍ය States
  const [customerPoints, setCustomerPoints] = useState(0); 
  const [redeemPointsInput, setRedeemPointsInput] = useState(""); 
  const [redeemedDiscount, setRedeemedDiscount] = useState(0); 
  const redeemInputRef = useRef(null); // Redeem input එකට ෆෝකස් කරන්න

 // 🔍 2. කස්ටමර්ගේ ෆෝන් නම්බර් එක ගැහුවම ඩේටාබේස් එකෙන් පොයින්ට්ස් ෆෙච් කරගැනීම
  const fetchCustomerPoints = async (phoneNum) => {
    const trimmedPhone = (phoneNum || "").trim();
    if (!trimmedPhone) {
      setCustomerPoints(0);
      setRedeemedDiscount(0);
      return;
    }

    let cachedPoints = 0;
    try {
      const pointsMap = JSON.parse(
        localStorage.getItem("pos_customer_points_map") || "{}"
      );
      const entry = pointsMap[trimmedPhone];
      if (entry !== undefined) {
        cachedPoints =
          typeof entry === "object" && entry !== null
            ? Number(entry.total_points || 0)
            : Number(entry || 0);
      }
    } catch (_) {}

    // Offline වුණත් cache එකේ තියෙන points මුලින්ම පෙන්වන්න
    if (cachedPoints > 0) {
      setCustomerPoints(cachedPoints);
    }

    try {
      const customerRef = doc(db, "customers", trimmedPhone);
      const customerSnap = await withTimeout(getDoc(customerRef), 500);

      if (customerSnap && customerSnap.exists()) {
        const data = customerSnap.data() || {};
        const currentYear = new Date().getFullYear().toString();
        const pts =
          data.last_year && data.last_year !== currentYear
            ? 0
            : Number(data.total_points || 0);

        console.log("Customer data found:", data);
        setCustomerPoints(pts);

        try {
          const pointsMap = JSON.parse(
            localStorage.getItem("pos_customer_points_map") || "{}"
          );
          pointsMap[trimmedPhone] = {
            name: data.name || "Valued Customer",
            total_points: pts,
            last_year: data.last_year || currentYear,
          };
          localStorage.setItem(
            "pos_customer_points_map",
            JSON.stringify(pointsMap)
          );
        } catch (_) {}
      } else {
        console.log("Customer not found in Firestore!");
        if (cachedPoints === 0) {
          setCustomerPoints(0);
        }
      }
    } catch (error) {
      console.error("Error fetching customer points:", error);
      if (cachedPoints === 0) {
        setCustomerPoints(0);
      }
    }
  };

  // 🌟 3. Payment Modal එක ඕපන් වෙද්දී හෝ Phone එක වෙනස් වෙද්දී points ස්වයංක්‍රීයව ලබා ගැනීම
  useEffect(() => {
    if (showModal && phone && phone.trim().length > 0) {
      fetchCustomerPoints(phone);
    } else if (!phone || phone.trim().length === 0) {
      setCustomerPoints(0);
      setRedeemedDiscount(0);
      setRedeemPointsInput("");
    }
  }, [showModal, phone]);
// ⭐ Points Redeem කිරීමේ ක්‍රියාවලිය
  const handleRedeemPoints = () => {
    // 🌟 බොක්ස් එක හිස් නම් කිසිම එරර් එකක් නොපෙන්වා නිකම්ම ඉවත් වේ
    if (!redeemPointsInput || redeemPointsInput.trim() === "") {
      return; 
    }

   const pointsToRedeem = parseInt(redeemPointsInput) || 0;

    if (pointsToRedeem <= 0) {
      return; // 0 හෝ ඊට අඩු නම් alert පෙන්වීමෙන් තොරව නිකම්ම මග හරියි
    }

    if (pointsToRedeem > customerPoints) {
      showRoundAlert(
        "warning",
        `කස්ටමර් සතුව ප්‍රමාණවත් පොයින්ට්ස් නොමැත! (පවතින පොයින්ට්ස්: ${customerPoints})`
      );
      return;
    }

    const discountAmount = pointsToRedeem; // 1 Point = Rs. 1.00
    const currentSubtotal = cart.reduce(
      (sum, item) => sum + item.ourPrice * item.qty,
      0
    );

    if (discountAmount > currentSubtotal) {
      showRoundAlert(
        "warning",
        "බිල් මුදලට වඩා වැඩි පොයින්ට්ස් ප්‍රමාණයක් රිඩීම් කළ නොහැක!"
      );
      return;
    }

    setRedeemedDiscount(discountAmount);
    showRoundAlert(
      "success",
      `සාර්ථකයි! රු. ${discountAmount} ක වට්ටමක් බිල් එකට යෙදිණි.`
    );
  };

  // 🌟 5. Subtotal, TotalSavings සහ Total ගණනය කිරීම (Parts + Services + Redeemed Discount)
  const partsSubtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.ourPrice * item.qty, 0),
    [cart]
  );
  const servicesSubtotal = useMemo(
    () => serviceItems.reduce((sum, srv) => sum + (Number(srv.total) || 0), 0),
    [serviceItems]
  );
  const subtotal = useMemo(
    () => partsSubtotal + servicesSubtotal,
    [partsSubtotal, servicesSubtotal]
  );
  const mktTotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.mktPrice * item.qty, 0),
    [cart]
  );
  const totalSavings = useMemo(
    () => (mktTotal > partsSubtotal ? mktTotal - partsSubtotal : 0),
    [mktTotal, partsSubtotal]
  );
  const total = Math.max(0, subtotal - redeemedDiscount);

  

const withTimeout = (promise, ms = 500) =>
  Promise.race([
    promise,
    new Promise((resolve) => setTimeout(() => resolve(null), ms)),
  ]);

const persistBillAndCredit = useCallback(
  async (shouldPrint, creditInfo = null) => {
    if (cart.length === 0 && serviceItems.length === 0) {
      showRoundAlert(
        "warning",
        lang === "si" ? "කරත්තය හිස්ය!" : "Cart is empty!"
      );
      return;
    }

    const loyaltyPhone =
      typeof phone !== "undefined" ? String(phone || "").trim() : "";
    const creditBoxCustId = String(
      creditInfo?.customerId ??
        (typeof creditCustomerId !== "undefined" ? creditCustomerId : "") ??
        ""
    ).trim();

    // Credit Box එකේ number එකක් දාලා තියෙනවා නම් ඒක ගන්නවා; නැත්නම් loyaltyPhone ගන්නවා
    const customerPhone = creditBoxCustId || loyaltyPhone;

    // වාහන අංකය (Vehicle Number) clean කරගැනීම
    const cleanVehicleNo =
      typeof vehicleNo !== "undefined"
        ? String(vehicleNo || "").trim().toUpperCase()
        : "";

    const currentSubtotal = cart.reduce(
      (sum, item) => sum + item.ourPrice * item.qty,
      0
    );
    const finalBillTotal = Math.max(0, currentSubtotal - redeemedDiscount);

    const cashGivenNum = Number(payment?.cash || 0);
    const computedNegativeBalance =
      cashGivenNum > 0 && cashGivenNum < finalBillTotal
        ? finalBillTotal - cashGivenNum
        : 0;

    const rawCreditAmt = Number(
      creditInfo?.creditAmount ??
        creditInfo?.creditPrice ??
        (typeof creditPriceInput !== "undefined" && creditPriceInput !== ""
          ? creditPriceInput
          : 0) ??
        computedNegativeBalance ??
        0
    );

    const hasCreditToSave =
      Number.isFinite(rawCreditAmt) &&
      rawCreditAmt > 0 &&
      Boolean(creditBoxCustId || customerPhone);

    const processedCartItems = cart.map((item) => ({
      ...item,
      cost: Number(
        item.cost || item.mktPrice || item.purchasePrice || item.buyingPrice || 0
      ),
    }));

   const billData = {
      bill_no: billNo,
      date: date,
      time: time,
      items: processedCartItems,
      serviceItems: serviceItems || [],
      customerPhone: customerPhone || "",
      customer_phone: customerPhone || "",
      pointsEarned: customerPhone ? Math.floor(finalBillTotal / 1000) : 0,
      subtotal: currentSubtotal,
      total: finalBillTotal,
      cash_given: cashGivenNum,
      credit_amount: hasCreditToSave ? rawCreditAmt : 0,
      customer_id: (creditBoxCustId || customerPhone) || null,
      vehicleNo: cleanVehicleNo || null,
      vehicle_no: cleanVehicleNo || null,
      points_discount: redeemedDiscount,
      totalSavings: (() => {
        const sub = currentSubtotal;
        const mkt = processedCartItems.reduce(
          (sum, item) =>
            sum + (item.mktPrice || item.ourPrice || 0) * item.qty,
          0
        );
        return mkt > sub ? mkt - sub : 0;
      })(),
      cashier: cashier,
      totalItemTypesCount: processedCartItems.length,
      paymentType: paymentMethod,
      cardDetails:
        paymentMethod === "Card"
          ? {
              type: payment.cardType || "Credit",
              bank: payment.bankName || "",
              last4: payment.cardLast4 || "",
            }
          : null,
    };

    try {
      await withTimeout(addDoc(collection(db, "bills"), billData), 1500);

      let billCreditAmt = 0;
      let latestTotalCredit = 0;
      let shouldShowCreditOnBill = false;

      if (hasCreditToSave) {
        billCreditAmt = rawCreditAmt;
        const targetCreditCustId = String(
          creditBoxCustId || customerPhone || ""
        ).trim();

        const creditDocPayload = {
          billNo: billNo,
          date: date,
          time: time,
          customerId: targetCreditCustId,
          customer_id: targetCreditCustId,
          phone: targetCreditCustId,
          vehicleNo: cleanVehicleNo || null,
          vehicle_no: cleanVehicleNo || null,
          creditAmount: billCreditAmt,
          credit_amount: billCreditAmt,
          billTotal: finalBillTotal,
          cashGiven: cashGivenNum,
          settled: false,
          status: "unpaid",
          createdAt: new Date(),
        };

        // `credits` collection එකට save කිරීම
        await withTimeout(
          addDoc(collection(db, "credits"), creditDocPayload),
          2000
        );

        // `credits` collection එකෙන් මේ customer ගේ සියලුම ණය එකතු කිරීම (අලුත් ණයත් ඇතුළුව)
        if (targetCreditCustId) {
          const allCreditsSnap = await withTimeout(
            getDocs(collection(db, "credits")),
            2000
          );

          if (allCreditsSnap && allCreditsSnap.docs) {
            latestTotalCredit = allCreditsSnap.docs.reduce((sum, d) => {
              const data = d.data() || {};
              const docCustId = String(
                data.customerId ??
                  data.customer_id ??
                  data.phone ??
                  data.customerPhone ??
                  ""
              ).trim();

              if (docCustId === targetCreditCustId) {
                if (
                  data.settled === true ||
                  data.isSettled === true ||
                  data.status === "paid"
                ) {
                  return sum;
                }
                const amt = Number(
                  data.creditAmount ?? data.credit_amount ?? data.amount ?? 0
                );
                return sum + (Number.isFinite(amt) ? amt : 0);
              }
              return sum;
            }, 0);

            if (latestTotalCredit < billCreditAmt) {
              latestTotalCredit = billCreditAmt;
            }

            try {
              const cachedMap = JSON.parse(
                localStorage.getItem("pos_last_credit_map") || "{}"
              );
              cachedMap[targetCreditCustId] = latestTotalCredit;
              localStorage.setItem(
                "pos_last_credit_map",
                JSON.stringify(cachedMap)
              );
            } catch (_) {}
          } else {
            try {
              const cachedMap = JSON.parse(
                localStorage.getItem("pos_last_credit_map") || "{}"
              );
              const prevCached = Number(cachedMap[targetCreditCustId] || 0);
              latestTotalCredit = prevCached + billCreditAmt;
              cachedMap[targetCreditCustId] = latestTotalCredit;
              localStorage.setItem(
                "pos_last_credit_map",
                JSON.stringify(cachedMap)
              );
            } catch (_) {
              latestTotalCredit = billCreditAmt;
            }
          }
        }

        shouldShowCreditOnBill = billCreditAmt > 0 || latestTotalCredit > 0;
      }

      if (
        typeof setReceiptBillCredit === "function" &&
        typeof setReceiptTotalCredit === "function" &&
        typeof setShowReceiptCreditSummary === "function"
      ) {
        setReceiptBillCredit(billCreditAmt);
        setReceiptTotalCredit(latestTotalCredit);
        setShowReceiptCreditSummary(shouldShowCreditOnBill);
      }

      // 🌟 සියලුම items වල stock qty එක parallel විදිහට වේගයෙන් අඩු කිරීම
      await withTimeout(
        Promise.allSettled(
          processedCartItems
            .filter((item) => item.id)
            .map((item) =>
              updateDoc(doc(db, "products", item.id), {
                qty: increment(-item.qty),
              })
            )
        ),
        600
      );
if (customerPhone) {
        const currentYear = new Date().getFullYear().toString();
        const formattedDate = new Date().toISOString().split("T")[0];

        const servicesTotal = (serviceItems || []).reduce(
          (sum, s) =>
            sum +
            Number(s.price ?? s.amount ?? s.total ?? s.rate ?? s.charge ?? 0),
          0
        );

        const combinedSubtotal = Number(currentSubtotal || 0) + servicesTotal;
        const pointsBaseTotal =
          Number(finalBillTotal || 0) >= combinedSubtotal
            ? Number(finalBillTotal || 0)
            : Math.max(0, combinedSubtotal - Number(redeemedDiscount || 0));

        const earnedPoints = Math.floor(Math.max(0, pointsBaseTotal) / 1000);
        const pointsRedeemedCount =
          parseInt(redeemPointsInput) ||
          (redeemedDiscount > 0 ? redeemedDiscount : 0);

        let pointsMap = {};
        try {
          pointsMap = JSON.parse(
            localStorage.getItem("pos_customer_points_map") || "{}"
          );
        } catch (_) {}

        const customerRef = doc(db, "customers", customerPhone);
        const customerSnap = await withTimeout(getDoc(customerRef), 1500);

        let basePoints = 0;
        let lastActiveYear = currentYear;
        let customerName = "Valued Customer";
        let customerExists = false;

        if (customerSnap && customerSnap.exists()) {
          const data = customerSnap.data() || {};
          customerExists = true;
          customerName = data.name || "Valued Customer";
          lastActiveYear = data.last_year || currentYear;
          basePoints = Number(data.total_points || 0);
        } else if (pointsMap[customerPhone] !== undefined) {
          const cached = pointsMap[customerPhone];
          if (typeof cached === "object" && cached !== null) {
            customerExists = true;
            customerName = cached.name || "Valued Customer";
            lastActiveYear = cached.last_year || currentYear;
            basePoints = Number(cached.total_points || 0);
          } else {
            customerExists = true;
            basePoints = Number(cached || 0);
          }
        }

        let updatedPoints = customerExists ? basePoints : 0;
        if (lastActiveYear !== currentYear) {
          updatedPoints = 0;
        }
        updatedPoints = updatedPoints - pointsRedeemedCount + earnedPoints;
        if (updatedPoints < 0) updatedPoints = 0;

        // Local cache එක වහාම update කිරීම
        try {
          pointsMap[customerPhone] = {
            name: customerName,
            total_points: Number(updatedPoints),
            last_year: currentYear,
            updated_at: formattedDate,
          };
          localStorage.setItem(
            "pos_customer_points_map",
            JSON.stringify(pointsMap)
          );
        } catch (_) {}

        // Receipt එකේ print වෙන්න කලින් UI state එකත් update කරන්න
        setCustomerPoints(Math.max(0, basePoints - pointsRedeemedCount));
        if (typeof setPointsEarned === "function") {
          setPointsEarned(earnedPoints);
        }

        const customerPayload = {
          phone: customerPhone,
          name: customerName,
          total_points: Number(updatedPoints),
          last_year: currentYear,
          updated_at: formattedDate,
          ...(customerExists ? {} : { created_at: formattedDate }),
        };

        await withTimeout(
          setDoc(customerRef, customerPayload, { merge: true }),
          1500
        );

        await withTimeout(
          addDoc(collection(db, "sales"), {
            bill_no: billNo,
            customer_phone: customerPhone,
            vehicle_no: cleanVehicleNo || null,
            vehicleNo: cleanVehicleNo || null,
            items: processedCartItems,
            serviceItems: serviceItems || [],
            services_total: servicesTotal,
            items_subtotal: Number(currentSubtotal || 0),
            total_amount: pointsBaseTotal,
            subtotal: combinedSubtotal,
            points_discount: redeemedDiscount,
            points_redeemed: pointsRedeemedCount,
            points_earned: earnedPoints,
            created_at: formattedDate,
            timestamp: new Date(),
          }),
          1500
        );
      }

      // 🌟 Receipt state render වූ පසු print කරන්න (cart / phone reset වීමට කලින්)
      if (shouldPrint) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        window.print();
      }

      const saved = localStorage.getItem("lastBillNo");
      const currentLastNo = saved ? parseInt(saved, 10) : 1000;
      const newMaxNo = Math.max(currentLastNo, billNo);
      localStorage.setItem("lastBillNo", String(newMaxNo));

      setCart([]);
      setServiceItems([]);
      setShowModal(false);
      setShowCreditBox(false);
      setCreditPriceInput("");
      setCreditCustomerId("");
      setPendingPrintFlag(false);
      setPayment({ cash: "", cardType: "Credit", bankName: "", cardLast4: "" });
      setPaymentMethod("Cash");
      setModalStep(0);
      setPhone("");
      setVehicleNo("");
      setCustomerPoints(0);
      setRedeemPointsInput("");
      setRedeemedDiscount(0);

      if (
        typeof setReceiptBillCredit === "function" &&
        typeof setReceiptTotalCredit === "function" &&
        typeof setShowReceiptCreditSummary === "function"
      ) {
        setReceiptBillCredit(0);
        setReceiptTotalCredit(0);
        setShowReceiptCreditSummary(false);
      }

      const nextNo = getNextBillNo();
      setBillNo(nextNo);

     setTimeout(() => {
        if (barcodeInputRef.current) barcodeInputRef.current.focus();
      }, 100);
    } catch (error) {
      console.error("Firestore sync error:", error);
      showRoundAlert(
        "error",
        `දත්ත සුරැකීමේදී දෝෂයක් ඇති විය: ${error.message}`
      );
    }
  },

 [
    cart,
    lang,
    billNo,
    date,
    time,
    cashier,
    paymentMethod,
    payment,
    phone,
    vehicleNo,
    creditCustomerId,
    creditPriceInput,
    redeemedDiscount,
    redeemPointsInput,
    getNextBillNo,
  ]
);

// 🌟 6. බිල් එක අවසන් කිරීම (Cash අඩු නම් Credit Box open කරයි)
const finishBilling = useCallback(
  async (shouldPrint) => {
    if (cart.length === 0 && serviceItems.length === 0) {
      showRoundAlert(
        "warning",
        lang === "si" ? "කරත්තය හිස්ය!" : "Cart is empty!"
      );
      return;
    }

    const currentSubtotal = cart.reduce(
      (sum, item) => sum + item.ourPrice * item.qty,
      0
    );
    const finalBillTotal = Math.max(0, currentSubtotal - redeemedDiscount);
    const cashGiven = Number(payment.cash || 0);

    if (paymentMethod === "Cash" && cashGiven < finalBillTotal) {
      const remainingCredit = Number((finalBillTotal - cashGiven).toFixed(2));
      setCreditPriceInput(String(remainingCredit));
      setCreditCustomerId((phone || "").trim());
      setCreditFocusedBtn("save");
      setPendingPrintFlag(Boolean(shouldPrint));
      setShowCreditBox(true);
      setTimeout(() => {
        if (creditCustomerIdRef.current) {
          creditCustomerIdRef.current.focus();
          creditCustomerIdRef.current.select();
        }
      }, 60);
      return;
    }

    await persistBillAndCredit(shouldPrint, null);
  },
  [
    cart,
    lang,
    payment.cash,
    paymentMethod,
    phone,
    redeemedDiscount,
    persistBillAndCredit,
  ]
);

useEffect(() => {
  if (showCreditBox) {
    setCreditFocusedBtn(null);
    setTimeout(() => {
      if (creditCustomerIdRef.current) {
        creditCustomerIdRef.current.focus();
        creditCustomerIdRef.current.select();
      }
    }, 60);
  }
}, [showCreditBox]);

const getFocusStyle = (fieldName) =>
  activeModalField === fieldName
    ? {
        border: "2px solid #facc15",
        boxShadow: "0 0 0 3px rgba(250, 204, 21, 0.35)",
        outline: "none",
      }
    : {
        boxShadow: "none",
        outline: "none",
      };
      

  // බිල්පත නැවත මුद्रණය කිරීම (Re Print)
  const handleRePrint = () => {
    // 1. මෙතනදී Duplicate කියන මාර්ක් එක දානවා රිසිට් එකට පෙන්වන්න
    setIsDuplicate(true);

    // 2. ටික වෙලාවකින් (DOM එක update වෙන්න ඉඩ දීලා) බිල් එක ප්‍රින්ට් කරනවා
    setTimeout(() => {
      window.print();
    }, 200);



    
    // ප්‍රින්ට් වීමෙන් පසු Reset වන කොටස
  setTimeout(() => {
    setIsDuplicate(false);
    
    // ⭐ සේව් වුණු අංකය පස්සට නොයාමට Math.max පාවිච්චි කරයි
    const saved = localStorage.getItem("lastBillNo");
    const currentLastNo = saved ? parseInt(saved, 10) : 1000;
    const newMaxNo = Math.max(currentLastNo, billNo);
    localStorage.setItem("lastBillNo", newMaxNo);

    setCart([]);
    setSearchedBill(false);
    setSearchedBillData(null);
    
    const nextNo = getNextBillNo();
    setBillNo(nextNo);
    setPaymentMethod("Cash");
    setPayment({ cash: "", cardType: "Credit", bankName: "", cardLast4: "" });

    if (barcodeInputRef.current) barcodeInputRef.current.focus();
  }, 1000);
  };
// 🌟 Credit Box Keyboard Navigation (ArrowDown / ArrowUp / ArrowLeft / ArrowRight / Enter)
useEffect(() => {
  if (!showCreditBox) return;

  const handleCreditBoxKeyDown = (e) => {
    const isNavKey =
      e.key === "ArrowDown" ||
      e.key === "ArrowUp" ||
      e.key === "ArrowLeft" ||
      e.key === "ArrowRight" ||
      e.key === "Enter";

    if (!isNavKey) return;

    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === "function") {
      e.stopImmediatePropagation();
    }

    const activeEl = document.activeElement;
    const isCustInput =
      activeEl === creditCustomerIdRef.current ||
      activeEl?.placeholder === "Phone No or Customer ID";
    const isSaveBtn = activeEl === creditSaveBtnRef.current;
    const isExitBtn = activeEl === creditExitBtnRef.current;

    // 2 (Customer ID) ඉඳන් ArrowDown එබුවම -> 3 (Save) Highlight වේ
    if (e.key === "ArrowDown") {
      setCreditFocusedBtn("save");
      setTimeout(() => {
        creditSaveBtnRef.current?.focus();
      }, 0);
      return;
    }

    // 3 (Save) හෝ 4 (Exit) ඉඳන් ArrowUp එබුවම -> ආයෙත් 2 (Customer ID) වෙත යයි
    if (e.key === "ArrowUp") {
      setCreditFocusedBtn(null);
      setTimeout(() => {
        if (creditCustomerIdRef.current) {
          creditCustomerIdRef.current.focus();
          creditCustomerIdRef.current.select();
        }
      }, 0);
      return;
    }

    // 3 (Save) <-> 4 (Exit) අතර ArrowLeft / ArrowRight වලින් මාරු වීම
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      if (isCustInput && !creditFocusedBtn) {
        return;
      }
      const nextBtn =
        creditFocusedBtn === "save" || isSaveBtn ? "exit" : "save";
      setCreditFocusedBtn(nextBtn);
      setTimeout(() => {
        if (nextBtn === "exit") {
          creditExitBtnRef.current?.focus();
        } else {
          creditSaveBtnRef.current?.focus();
        }
      }, 0);
      return;
    }

    // Enter එබුවම
    if (e.key === "Enter") {
      if (isCustInput && creditFocusedBtn !== "save" && creditFocusedBtn !== "exit") {
        setCreditFocusedBtn("save");
        setTimeout(() => {
          creditSaveBtnRef.current?.focus();
        }, 0);
        return;
      }

      if (creditFocusedBtn === "exit" || isExitBtn) {
        creditExitBtnRef.current?.click();
      } else {
        creditSaveBtnRef.current?.click();
      }
    }
  };

  window.addEventListener("keydown", handleCreditBoxKeyDown, true);
  return () => {
    window.removeEventListener("keydown", handleCreditBoxKeyDown, true);
  };
}, [showCreditBox, creditFocusedBtn]);

// ග්ලේාබල් කීබෝඩ් ෂෝට්කට්ස් (Global Keyboard Shortcuts)
  useEffect(() => {
    const handleGlobalKeyDown = (e) => {
      if (searchMode) {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          setSearchFocusStep(prev => (prev === 1 ? 2 : prev === 2 ? 1 : 1));
          return;
        }
        if (e.key === "ArrowDown") {
          e.preventDefault();
          setSearchFocusStep(1);
          return;
        }
        if (e.key === "ArrowUp") {
          e.preventDefault();
          setSearchFocusStep(0);
          return;
        }
        if (e.key === "Enter") {
          e.preventDefault();
          if (searchFocusStep === 0) {
            setSearchFocusStep(1);
          } else if (searchFocusStep === 1) {
            handleBillSearch();
          } else if (searchFocusStep === 2) {
            setSearchMode(false);
            setSearchFocusStep(0);
          }
          return;
        }
      }
if (showModal) {
        if (showBankDropdown) {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setBankSelectedIndex(prev => (prev < popularBanks.length - 1 ? prev + 1 : 0));
            return;
          }
          if (e.key === "ArrowUp") {
            e.preventDefault();
            setBankSelectedIndex(prev => (prev > 0 ? prev - 1 : popularBanks.length - 1));
            return;
          }
          if (e.key === "Enter") {
            e.preventDefault();
            setPayment(prev => ({ ...prev, bankName: popularBanks[bankSelectedIndex] }));
            setShowBankDropdown(false);
            setModalStep(3); 
            return;
          }
          if (e.key === "Escape") {
            setShowBankDropdown(false);
            return;
          }
        }

      
  // 🌟 1. Phone ඉන්පුට් එකේදී Enter ඔබන විට ක්‍රියාත්මක වන ආකාරය
  if (e.key === "Enter") {
    const activeEl = document.activeElement;
    if (phoneInputRef.current && activeEl === phoneInputRef.current) {
      e.preventDefault();
      e.stopPropagation();
      setModalStep(0);    // Step 0 (Cash/Card selection) වෙත පමුණුවයි
      phoneInputRef.current.blur(); 
      return;
    }
  }

  // 🌟 2. වම / දකුණ ඊතල මඟින් ක්‍රම මාරු කිරීම (Cash/Card, Card Type, Print/Save Yes/No)
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    if (modalStep === 0) {
      e.preventDefault();
      setPaymentMethod(prev => (prev === "Cash" ? "Card" : "Cash"));
    } else if (paymentMethod === "Card" && modalStep === 2) {
      e.preventDefault();
      setPayment(prev => ({ ...prev, cardType: prev.cardType === "Credit Card" ? "Debit Card" : "Credit Card" }));
    } else if (modalStep === 4) {
      e.preventDefault();
      setYesNoSelection(prev => (prev === 'yes' ? 'no' : 'yes'));
    }
    return;
  }

  // 🌟 3. ග්ලෝබල් Enter පාලනය (පියවරෙන් පියවර ඉදිරියට යාම)
  if (e.key === "Enter") {
    const activeEl = document.activeElement;
    if (phoneInputRef.current && activeEl === phoneInputRef.current) {
      return;
    }

    e.preventDefault();
    
    if (modalStep === 0) {
      if (paymentMethod === "Cash") {
        setModalStep(1); // Cash input එකට යයි
        setPayment(prev => ({ ...prev, cash: "" })); 
        setTimeout(() => {
          if (cashInputRef && cashInputRef.current) {
            cashInputRef.current.focus(); 
          }
        }, 50);
      } else {
        setModalStep(2); // Card details වෙත යයි
      }
    } else if (modalStep === 1) {
      if (paymentMethod === "Cash") {
        setModalStep(4); // Print / Save වෙත යයි
      }
    } else if (modalStep === 2) {
      if (!showBankDropdown) {
        setShowBankDropdown(true);
      } else {
        setModalStep(3);
      }
    } else if (modalStep === 3) {
      setModalStep(4);
    } else if (modalStep === 4) {
      if (finishBilling) {
        finishBilling(yesNoSelection === 'yes');
      }
    }
    return;
  }

  // 🌟 4. පහළ ඊතලය (ArrowDown) මඟින් ස්ටෙප්ස් අතර පහළට ගමන් කිරීම
  if (e.key === "ArrowDown") {
    e.preventDefault();
    if (modalStep === 2 && paymentMethod === "Card" && !showBankDropdown) {
      setShowBankDropdown(true);
      return;
    }
    setModalStep(prev => Math.min(prev + 1, 4));
    return;
  }

  // 🌟 5. උඩ ඊතලය (ArrowUp) මඟින් ස්ටෙප්ස් අතර උඩට ගමන් කිරීම
  if (e.key === "ArrowUp") {
    e.preventDefault();
    // 🌟 Cash step එකේදී (modalStep === 1) හෝ වෙනත් තැනකදී Up Arrow එබූ විට points redeem box එකට යාමට අවශ්‍ය නම් මෙතැනින් පාලනය කළ හැක
    const redeemBox = document.getElementById("pointsRedeemInputBox");
    if (modalStep === 1 && redeemBox) {
      redeemBox.focus();
      redeemBox.select();
      return;
    }
    setModalStep(prev => Math.max(prev - 1, 0));
    return;
  }


       // 🌟 2. අනෙකුත් Modal Steps සඳහා Enter පාලනය (පියවරෙන් පියවර ඉදිරියට යාම)
        if (e.key === "Enter") {
          const activeEl = document.activeElement;
          
          // 🌟 1. Phone එක ඇතුළේ ඉද්දි මේ ග්ලෝබල් එන්ටර් එක වැඩ කිරීම වළක්වයි (Phone එකේ තියෙන වෙනම onKeyDown එකෙන් ඒක බලාගනී)
          if (phoneInputRef.current && activeEl === phoneInputRef.current) {
            return;
          }

          e.preventDefault();
          
          if (modalStep === 0) {
            // 🌟 2. මෙතැනදී තමයි Cash/Card බටන් එක උඩ ඉඳලා Enter කරද්දී ඊළඟ ස්ටෙප් එකට යන්නේ
            if (paymentMethod === "Cash") {
              setModalStep(1);
              setPayment(prev => ({ ...prev, cash: "" })); 
              setTimeout(() => {
                if (cashInputRef && cashInputRef.current) {
                  cashInputRef.current.focus(); 
                }
              }, 50);
            } else {
              setModalStep(2);
            }
          } else if (modalStep === 1) {
            // Cash input එකෙන් පසු කෙළින්ම Print/Save (Step 4) වෙත යයි
            if (paymentMethod === "Cash") {
              setModalStep(4); 
            }
          } else if (modalStep === 2) {
            // Card එකේදී බැංකු ඩ්‍රොප්ඩවුන් එක ඕපන් කිරීම
            if (!showBankDropdown) {
              setShowBankDropdown(true);
            } else {
              setModalStep(3);
            }
          } else if (modalStep === 3) {
            // Card Last 4 digits එකෙන් පසු Print/Save (Step 4) වෙත යයි
            setModalStep(4);
          } else if (modalStep === 4) {
            if (finishBilling) {
              finishBilling(yesNoSelection === 'yes');
            }
          }
          return;
        }
        return;
      }
      if (e.ctrlKey) {
        if (e.key.toLowerCase() === "s") {
          e.preventDefault();
          setSearchMode(prev => {
            const nextMode = !prev;
            if (nextMode) {
              setSearchFocusStep(0);
              setTimeout(() => {
                if (searchInputRef.current) searchInputRef.current.focus();
              }, 50);
            }
            return nextMode;
          });
          return;
        }
        if (e.key.toLowerCase() === "c") {
          e.preventDefault();
          clearBill();
          return;
        }

        // Ctrl + N ෂෝට්කට් එක මඟින් ඊළඟ බිල්පතට යාම
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "n") {
          e.preventDefault(); 
          handleNextBill();   
          return;
        }
        if (e.key.toLowerCase() === "l") {
          e.preventDefault();
          setLang(prev => (prev === "si" ? "en" : "si"));
          return;
        }
        // Ctrl + D ෂෝට්කට් එකෙන් Re Print එක ක්‍රියාත්මක කිරීමට
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
          e.preventDefault();
          if (searchedBill) {
            handleRePrint();
          }
        }
      }

      if (e.key === "Enter") {
        if (barcodeInputRef.current && document.activeElement !== barcodeInputRef.current) {
          const isAnyTableInput = Object.values(inputRefs.current).some(row => 
            row && (row.qty === document.activeElement || row.mktPrice === document.activeElement || row.ourPrice === document.activeElement)
          );
          if (!isAnyTableInput) {
            barcodeInputRef.current.focus();
          }
        }
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, [
    showModal,
    modalStep,
    paymentMethod,
    showBankDropdown,
    bankSelectedIndex,
    cart,
    serviceItems,
    lang,
    clearBill,
    finishBilling,
    yesNoSelection,
    searchMode,
    searchFocusStep,
    searchedBill,
    handleNextBill,
  ]);



  // Keyboard Shortcuts (Ctrl+H, Ctrl+U, Ctrl+I) සහ Arrow Key Navigation
useEffect(() => {
  const handleKeyDown = (e) => {
    // 1. Ctrl + H එබූ විට Bill එක Hold කිරීම
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "h") {
      e.preventDefault();
      handleHoldBill();
    }

    // 2. Ctrl + U එබූ විට Held Bills Modal එක ඇරීම / වැසීම
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "u") {
      e.preventDefault();
      setShowHeldModal((prev) => {
        if (!prev) setSelectedIndex(0); // ඇරෙනකොට පළමු බිල් එක Select කර තබයි
        return !prev;
      });
    }

    // 3. Ctrl + I එබූ විට Item Return Modal එක ඇරීම / වැසීම
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "i") {
      e.preventDefault();
      setIsReturnModalOpen((prev) => !prev);
    }

    // 4. Ctrl + K එබූ විට Service Price Modal එක ඇරීම / වැසීම
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      setIsServiceModalOpen((prev) => !prev);
    }




    // ... මීට පහළින් තියෙන අනිත් shortcut / arrow key checks එහෙම්මම තියන්න

    // 3. Held Modal එක ඇරලා තියෙන වෙලාවට ESC, Arrow Keys සහ Enter වැඩ කිරීම
    if (showHeldModal) {
      // ESC ඕනෑම වෙලාවක (බිල් නැතත්) වැඩ කිරීමට
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowHeldModal(false);
        return;
      }

      // බිල් තියෙනවා නම් පමණක් Arrow keys සහ Enter වැඩ කරයි
      if (heldBills.length > 0) {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSelectedIndex((prev) => (prev < heldBills.length - 1 ? prev + 1 : 0));
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSelectedIndex((prev) => (prev > 0 ? prev - 1 : heldBills.length - 1));
        } else if (e.key === 'Enter') {
          e.preventDefault();
          if (heldBills[selectedIndex]) {
            handleResumeBill(heldBills[selectedIndex]);
          }
        }
      }
    }
  };

  window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
}, [cart, heldBills, showHeldModal, selectedIndex, billNo]);


  useEffect(() => {
    if (searchMode) {
      if (searchFocusStep === 0 && searchInputRef.current) {
        searchInputRef.current.focus();
      } else if (searchFocusStep === 1 && searchBtnRef.current) {
        searchBtnRef.current.focus();
      } else if (searchFocusStep === 2 && exitBtnRef.current) {
        exitBtnRef.current.focus();
      }
    }
  }, [searchFocusStep, searchMode]);

 return (
    <div
      style={{
        display: "flex",
        fontSize: `${fontSize}px`,
        width: "100%",
        maxWidth: "100%",
        minHeight: "100vh",
        overflowX: "hidden",
        background: isDarkMode ? "#121212" : "#f0f2f5",
        color: isDarkMode ? "#fff" : "#000",
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "flex-start",
          padding: isMobile ? "10px" : "20px",
          gap: isMobile ? "12px" : "20px",
          width: "100%",
          maxWidth: "100%",
          flexWrap: "wrap",
          boxSizing: "border-box",
        }}
      >
        {/* Receipt Preview & Barcode Input Container */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "15px",
            width: isMobile ? "100%" : "480px",
            maxWidth: "100%",
            minWidth: 0,
            boxSizing: "border-box",
          }}
        >
         {/* 1. ස්කෑන් කරන සහ සෙවුම් කරන කොටස (Autocomplete Dropdown සමඟ) */}
{!searchedBill && (
  <div
    style={{
      position: "relative",
      background: isDarkMode ? "#1e1e1e" : "#fff",
      padding: "12px",
      border: "1px solid #555",
      borderRadius: "6px",
      boxSizing: "border-box",
      width: "100%",
      maxWidth: "100%",
      overflow: "hidden",
    }}
  >
    <label
      style={{
        display: "block",
        fontSize: "13px",
        marginBottom: "5px",
        color: isDarkMode ? "#aaa" : "#555",
        fontWeight: "bold",
      }}
    >
      {lang === "si"
        ? "භාණ්ඩ ස්කෑන් කරන්න / නමින් සොයන්න (Scan / Search):"
        : "Scan Barcode / Search Item:"}
    </label>

    <div
      style={{
        display: "flex",
        flexWrap: "wrap",
        gap: "8px",
        alignItems: "center",
        width: "100%",
        position: "relative",
        zIndex: 2,
      }}
    >
      <input
        ref={barcodeInputRef}
        value={barcode}
        onChange={handleBarcodeChange}
        onKeyDown={(e) => {
          if (showSuggestions && suggestions.length > 0) {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setSuggestionIndex((prev) =>
                prev < suggestions.length - 1 ? prev + 1 : 0
              );
              return;
            }
            if (e.key === "ArrowUp") {
              e.preventDefault();
              setSuggestionIndex((prev) =>
                prev > 0 ? prev - 1 : suggestions.length - 1
              );
              return;
            }
            if (e.key === "Enter") {
              e.preventDefault();
              selectSuggestedItem(suggestions[suggestionIndex]);
              return;
            }
          }
          if (["ArrowLeft", "ArrowRight"].includes(e.key)) return;
          handleSearch(e);
        }}
        placeholder="Scan UPC or type item name..."
        style={{
          flex: "1 1 200px",
          minWidth: 0,
          width: "100%",
          padding: "10px",
          boxSizing: "border-box",
          background: isDarkMode ? "#333" : "#fff",
          color: isDarkMode ? "#fff" : "#000",
          border: "1px solid #777",
          borderRadius: "4px",
          fontSize: "16px",
          outline: "none",
        }}
        autoFocus
      />

      {isMobile && (
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setShowScanner(true)}
          style={{
            padding: "10px 12px",
            background: "#2563eb",
            color: "#fff",
            border: "none",
            borderRadius: "4px",
            fontWeight: 700,
            cursor: "pointer",
            flexShrink: 0,
            position: "relative",
            zIndex: 3,
          }}
          title="Scan Barcode with Camera"
        >
          📷
        </button>
      )}
    </div>
  

              {/* 1. ඩ්‍රොප්ඩවුන් එක පෙන්විය යුතුද සහ අයිටම් ලැයිස්තුව හිස් නැද්දැයි පරීක්ෂා කිරීම */}
              {showSuggestions && suggestions.length > 0 && (
                <div
                  style={{
                    position: "absolute",
                    top: "100%",
                    left: 0,
                    width: "100%",
                    background: isDarkMode ? "#1a1a1a" : "#ffffff",
                    border: "2px solid #3498db",
                    borderRadius: "0 0 6px 6px",
                    zIndex: 9999,
                    maxHeight: "220px",
                    overflowY: "auto",
                    boxShadow: "0 8px 16px rgba(0,0,0,0.4)",
                  }}
                >
                  {suggestions.map((item, index) => {
                    const isSelected = index === suggestionIndex;
                    return (
                      <div
                        key={item.id}
                        ref={(el) => (suggestionItemRefs.current[index] = el)}
                        onClick={() => selectSuggestedItem(item)}
                        style={{
                          padding: "10px 12px",
                          cursor: "pointer",
                          borderBottom: "1px solid rgba(150,150,150,0.3)",
                          background: isSelected
                            ? "#2980b9"
                            : isDarkMode
                              ? "#1a1a1a"
                              : "#ffffff",
                          color: isSelected
                            ? "#ffffff"
                            : isDarkMode
                              ? "#ffffff"
                              : "#000000",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "8px",
                          fontSize: "14px",
                          fontWeight: isSelected ? "bold" : "normal",
                        }}
                      >
                        <span style={{ minWidth: 0, wordBreak: "break-word" }}>
                          <b>{lang === "si" ? item.item_name_si : item.item_name_en}</b>{" "}
                          ({item.upc_code})
                        </span>
                        <span
                          style={{
                            color: isSelected ? "#f1c40f" : "#27ae60",
                            fontWeight: "bold",
                            whiteSpace: "nowrap",
                          }}
                        >
                          Rs. {item.ourPrice || item.our_price || item.price || 0}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

{/* නියම බිල්පත පෙන්වන කොටස (className="receipt-box" මඟින් ප්‍රින්ට් වීමට පමණක් වෙන් කර ඇත) */}
<div className="receipt-box" style={{ padding: "20px", border: "1px solid #000", background: isDarkMode ? '#1e1e1e' : '#d4d3d3', color: isDarkMode ? '#fff' : '#000', boxShadow: "0 4px 8px rgba(0,0,0,0.1)" }}>
  
  {/* බිල්පතේ උඩම කොටස: Logo, කඩේ නම, ලිපිනය සහ දුරකථන අංකය */}
  <div style={{ textAlign: "center", borderBottom: `1px solid ${isDarkMode ? '#555' : '#000'}`, paddingBottom: "8px" }}>
    <div
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        marginBottom: "-4px",
      }}
    >
      <img
        src="/logo.png"
        alt="Shop Logo"
        onError={(e) => {
          e.currentTarget.parentElement.style.display = "none";
        }}
        style={{
          maxWidth: "240px",
          maxHeight: "130px",
          width: "auto",
          height: "auto",
          display: "block",
          objectFit: "contain",
          filter: isDarkMode ? "none" : "grayscale(100%) contrast(125%)",
        }}
      />
    </div>
     <p style={{ color: '#000',fontFamily: "'Constantia",fontSize: "22px",lineHeight: "1.4",margin: "0" }}>
    {lang === "si" ? "Kumara Enterprises & Bajaj Service Center" : "Kumara Enterprises & Bajaj Service Center"}</p>
    
    <h2 style={{ fontFamily: "'Noto Sans Sinhala', sans-serif", fontSize: "12px", lineHeight: "1.2", whiteSpace: "nowrap", color: isDarkMode ? '#fff' : '#000', margin: "0 0 2px 0" }}>
      
  {lang === "si"
    ? "\u0d9a\u0dd4\u0db8\u0dcf\u0dbb \u0d91\u0db1\u0dca\u0da7\u0dbb\u0dca\u0db4\u0dca\u200d\u0dbb\u0dba\u0dd2\u0dc3\u0dc3\u0dca \u0d87\u0db1\u0dca\u0da9\u0dca \u0dc3\u0dbb\u0dca\u0dc0\u0dd2\u0dc3\u0dca \u0dc3\u0dd9\u0db1\u0dca\u0da7\u0dbb\u0dca"
    : "Kumara Enterprises & bajaj Service Center"}
</h2>
    <p style={{ fontFamily: "'Noto Sans Sinhala', sans-serif", fontSize: "12px", color: isDarkMode ? '#ddd' : '#000', lineHeight: "1.4", margin: "0" }}>
      {lang === "si" ? "මිරිස්වත්ත, බෙන්තොට" : "Miriswatta, Bentota."}<br />
      077-4231250<br />
      
    </p>
  </div>

{/* බිල්පත් අංකය, අයකැමි, දිනය, Loyalty Phone සහ වාහන අංකය පෙන්වන කොටස */}
<div style={{ margin: "10px 0", borderBottom: `1px solid ${isDarkMode ? '#555' : '#000'}`, paddingBottom: "10px", fontSize: "15px" }}>
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px", marginBottom: "5px" }}>
    <span style={{ display: "inline-flex", alignItems: "baseline", gap: "4px", whiteSpace: "nowrap" }}>
      <span>{lang === "si" ? "බිල්පත් අංකය:" : "Bill No:"}</span>
      <b style={{ color: isDarkMode ? '#ffb300' : '#000' }}>{billNo}</b>
    </span>

    <span style={{ display: "inline-flex", alignItems: "baseline", gap: "4px", whiteSpace: "nowrap" }}>
      <span>{lang === "si" ? "අයකැමි :" : "Cashier :"}</span>
      <b style={{ color: '#080808fb' }}>{cashier}</b>
    </span>
  </div>

  {(() => {
    const safeLoyaltyPhone = typeof loyaltyPhone !== "undefined" ? loyaltyPhone : "";
    const phoneToDisplay =
      safeLoyaltyPhone ||
      (typeof phone !== "undefined" ? phone : "") ||
      searchedBillData?.loyaltyPhone ||
      searchedBillData?.phone ||
      "";

    const vehicleToDisplay = (
      (typeof vehicleNo !== "undefined" ? vehicleNo : "") ||
      searchedBillData?.vehicleNo ||
      searchedBillData?.vehicle_no ||
      ""
    )
      .toString()
      .trim();

    return (
      <>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px", marginBottom: (phoneToDisplay || vehicleToDisplay) ? "5px" : "0px" }}>
          <span>
            {lang === "si" ? "දිනය :" : "Date :"}{" "}
            {searchedBillData?.date ? `${searchedBillData.date} ${searchedBillData.time || ''}` : `${date} ${time}`}
          </span>
          <span style={{ fontWeight: "bold", color: paymentMethod === 'Card' ? '#3498db' : '#101111f1', whiteSpace: "nowrap" }}>
            {paymentMethod}
          </span>
        </div>

        {(phoneToDisplay || searchedBillData?.customerPhone || searchedBillData?.customer_phone || searchedBillData?.phone) && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: vehicleToDisplay ? "4px" : "0px" }}>
            <span>
              {lang === "si" ? "පාරිභෝගික අංකය:" : "Loyalty Phone:"}{" "}
              <b>{phoneToDisplay || searchedBillData?.customerPhone || searchedBillData?.customer_phone || searchedBillData?.phone}</b>
            </span>
          </div>
        )}

        {vehicleToDisplay && (
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <span>
              {lang === "si" ? "වාහන අංකය -" : "Vehicle No -"}{" "}
              <b>{vehicleToDisplay}</b>
            </span>
          </div>
        )}
      </>
    );
  })()}
</div>


      {/* බිල් අයිටම් එකතු කරන සහ පෙන්වන මේසය (Table) */}
<table style={{ width: "100%", borderCollapse: "collapse" }}>
  <thead>
    <tr
      style={{
        borderBottom: `1px solid ${isDarkMode ? "#555" : "#000"}`,
        textAlign: "left",
        fontSize: "20px",
      }}
    >
      <th style={{ padding: "5px", width: "45px" }}>
        {lang === "si" ? "ප්‍රමාණය" : "Qty"}
      </th>
      {SHOW_MRP_AND_SAVINGS && (
        <th style={{ padding: "5px", textAlign: "center" }}>
          {lang === "si" ? "සදහන් මිල" : "Mkt Price"}
        </th>
      )}
      <th style={{ padding: "5px 6px 5px 0px", textAlign: "right" }}>
        {lang === "si" ? "මිල" : "Our Price"}
      </th>
      <th style={{ padding: "5px 0px 5px 5px", textAlign: "right" }}>
        {lang === "si" ? "එකතුව" : "Total"}
      </th>
    </tr>
  </thead>



  <tbody>
    {cart.length > 0 && (
      <tr>
        <td
          colSpan="4"
          style={{
            textAlign: "center",
            fontWeight: "bold",
            padding: "6px 0 2px 0",
            fontSize: "15px",
          }}
        >
          {lang === "si" ? "----අමතර කොටස්----" : "----Spare Parts----"}
        </td>
      </tr>
    )}
    {cart.map((item, i) => (
      <tr key={item.id || i} style={{ borderBottom: `1px dashed ${isDarkMode ? '#444' : '#ccc'}` }}>
        <td colSpan="4" style={{ padding: "8px 0" }}>
          {/* භාණ්ඩයේ නම සහ අයිටම් එක ඉවත් කිරීමට (Remove) ඇති බොත්තම */}
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "3px" }}>
            <span style={{ fontWeight: "bold", color: isDarkMode ? '#fff' : 'black', fontSize: "14px" }}>
              {lang === "si" ? (item.nameSi || item.nameEn || "") : (item.nameEn || item.nameSi || "")}
            </span>
            {!searchedBill && (
              <button
                onClick={() => removeItem(i)}
                title="Remove Item"
                style={{ background: 'transparent', border: 'none', color: '#e74c3c', cursor: 'pointer', fontSize: '16px', fontWeight: 'bold', padding: '0 5px' }}
              >
                ×
              </button>
            )}
          </div>

          {/* ප්‍රමාණය, මාකට් ප්‍රයිස්, අපේ මිල සහ එකතුව වෙනස් කළ හැකි Input කොටු */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: SHOW_MRP_AND_SAVINGS ? "55px 1fr 1fr 1fr" : "55px 1.2fr 1fr",
              alignItems: "center",
              gap: "6px",
            }}
          >
            {/* ප්‍රමාණය (Qty) Input එක */}
            <input
              type="text"
              inputMode="decimal"
              value={item.qty}
              ref={(el) => {
                if (!inputRefs.current[i]) inputRefs.current[i] = {};
                inputRefs.current[i].qty = el;
              }}
              onFocus={(e) => e.target.select()}
              onChange={(e) => updateItemField(i, "qty", e.target.value)}
              onKeyDown={(e) => handleTableKeyDown(e, i, "qty")}
              style={{
                width: "50px",
                textAlign: "center",
                padding: "4px",
                background: "transparent",
                color: isDarkMode ? "#fff" : "#000",
                border: "none",
                outline: "none",
                fontSize: "15px",
              }}
            />

            {SHOW_MRP_AND_SAVINGS && (
              <>
                {/* සදහන් මිල (Market Price) Input එක - .toFixed(2) යොදා ඇත */}
                <input
                  type="text"
                  inputMode="decimal"
                  value={
                    item.mktPrice !== undefined && item.mktPrice !== "" && !isNaN(item.mktPrice)
                      ? Number(item.mktPrice).toFixed(2)
                      : item.mktPrice || ""
                  }
                  ref={(el) => {
                    if (!inputRefs.current[i]) inputRefs.current[i] = {};
                    inputRefs.current[i].mktPrice = el;
                  }}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => updateItemField(i, "mktPrice", e.target.value)}
                  onKeyDown={(e) => handleTableKeyDown(e, i, "mktPrice")}
                  style={{
                    width: "100%",
                    textAlign: "center",
                    padding: "4px",
                    background: "transparent",
                    color: isDarkMode ? "#fff" : "#000",
                    border: "none",
                    outline: "none",
                    fontSize: "15px",
                  }}
                />
              </>
            )}

            {/* අපේ මිල (Our Price) Input එක - .toFixed(2) යොදා ඇත */}
            <input
              type="text"
              inputMode="decimal"
              value={
                item.ourPrice !== undefined && item.ourPrice !== "" && !isNaN(item.ourPrice)
                  ? Number(item.ourPrice).toFixed(2)
                  : item.ourPrice || ""
              }
              ref={(el) => {
                if (!inputRefs.current[i]) inputRefs.current[i] = {};
                inputRefs.current[i].ourPrice = el;
              }}
              onFocus={(e) => e.target.select()}
              onChange={(e) => updateItemField(i, "ourPrice", e.target.value)}
              onKeyDown={(e) => handleTableKeyDown(e, i, "ourPrice")}
              style={{
                width: "100%",
                textAlign: "right",
                padding: "4px",
                background: "transparent",
                color: isDarkMode ? "#fff" : "#000",
                border: "none",
                outline: "none",
                fontSize: "15px",
                transform: "translateX(12px)",
              }}
            />

            {/* එකතුව (Total) */}
            <span
              style={{
                fontWeight: "bold",
                textAlign: "right",
                fontSize: "15px",
                display: "inline-block",
                transform: "translateX(2px)",
              }}
            >
              {((parseFloat(item.ourPrice) || 0) * (parseFloat(item.qty) || 0)).toFixed(2)}
            </span>
          </div>
        </td>
      </tr>
    ))}

    {serviceItems.length > 0 && (
      <tr>
        <td colSpan="4" style={{ paddingTop: "8px" }}>
          <div
            style={{
              textAlign: "center",
              fontWeight: "bold",
              fontSize: "15px",
              marginBottom: "6px",
            }}
          >
            {lang === "si" ? "----සේවා සැපයිම----" : "----Services----"}
          </div>
          {serviceItems.map((srv, idx) => (
            <div
              key={`${srv.id || "srv"}-${idx}`}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                padding: "4px 2px",
                fontSize: "15px",
              }}
            >
              <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <span>{srv.name}</span>
                {!searchedBill && (
                  <button
                    type="button"
                    onClick={() =>
                      setServiceItems((prev) => prev.filter((_, i) => i !== idx))
                    }
                    title="Remove Service"
                    style={{
                      background: "transparent",
                      border: "none",
                      color: "#e74c3c",
                      cursor: "pointer",
                      fontSize: "15px",
                      fontWeight: "bold",
                      padding: "0 4px",
                    }}
                  >
                    ×
                  </button>
                )}
              </span>
              <span style={{ fontWeight: "bold", paddingRight: "2px" }}>
                {Number(srv.total || 0).toFixed(2)}
              </span>
            </div>
          ))}
        </td>
      </tr>
    )}
  </tbody>
</table>

          {/*  මුළු එකතුව, ගෙවූ මුදල සහ ඉතිරි මුදල් පෙන්වන පහළ කොටස */}
          <div
            style={{
              marginTop: "15px",
              borderTop: `1px solid ${isDarkMode ? "#555" : "#000"}`,
              paddingTop: "10px",
              fontSize: "16px",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "50px",
                marginBottom: "4px",
                fontWeight: "bold",
              }}
            >
              <span>{lang === "si" ? "මුළු එකතුව:" : "Grand Total:"}</span>
              <span style={{ minWidth: "90px", textAlign: "right" }}>
                {total.toFixed(2)}
              </span>
            </div>

            {/* මුදල් මඟින් (Cash) ගෙවන විට පමණක් පෙන්වන කොටස */}
            {paymentMethod === "Cash" && (
              <>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: "50px",
                    marginBottom: "4px",
                  }}
                >
                  <span>{lang === "si" ? "ගෙවූ මුදල:" : "Cash Given:"}</span>
                  <span style={{ minWidth: "90px", textAlign: "right" }}>
                    {Number(payment.cash || 0).toFixed(2)}
                  </span>
                </div>

                <div
                  style={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: "50px",
                    marginBottom: "10px",
                    fontWeight: "bold",
                  }}
                >
                  <span>{lang === "si" ? "ඉතිරි මුදල:" : "Balance:"}</span>
                  <span style={{ minWidth: "90px", textAlign: "right" }}>
                    {(Number(payment.cash || 0) - total).toFixed(2)}
                  </span>
                </div>
              </>
            )}

           {/* පාරිභෝගිකයාට ඉතිරි වූ මුළු ලාභය පෙන්වීම */}
            {SHOW_MRP_AND_SAVINGS && totalSavings > 0 && (
              <div
                style={{
                  margin: "15px 0",
                  padding: "10px",
                  border: `2px solid ${isDarkMode ? "#050505f6" : "#000"}`,
                  textAlign: "center",
                  fontSize: "20px",
                  background: isDarkMode ? "#0e0d0d" : "#fff",
                }}
              >
                {lang === "si"
                  ? "ඔබට ලැබුණු ලාභය රුපියල්"
                  : "Your Total Savings: Rs."}
                <div
                  style={{
                    fontWeight: "bold",
                    fontSize: "22px",
                    color: "#070707e8",
                  }}
                >
                  {totalSavings.toFixed(2)}
                </div>
              </div>
            )}

            {cart.length > 0 && (
              <div
                style={{
                  margin: "10px 0",
                  padding: "6px",
                  border: `1px solid ${isDarkMode ? "#555" : "#000"}`,
                  textAlign: "center",
                  fontSize: "16px",
                  fontWeight: "bold",
                  background: isDarkMode ? "#2c2c2c" : "#fff",
                }}
              >
                {lang === "si"
                  ? `භාණ්ඩ ගණන : ${cart.length}`
                  : `Total Items: ${cart.length}`}
              </div>
            )}
           

            {/* ========================================== */}
            {/* කාඩ් විස්තර බිල්පතේ මුළුමනින්ම යටටම දැමූ කොටස */}
            {/* ========================================== */}
            {paymentMethod === 'Card' && payment.bankName && (
              <div style={{ marginTop: "12px", padding: "8px", borderTop: `1px dashed ${isDarkMode ? '#555' : '#000'}`, textAlign: "center", fontSize: "14px", fontWeight: "bold", color: '#3498db' }}>
                {lang === "si" ? "කාඩ්පත් විස්තර: " : "Card Details: "} 
                {payment.bankName} - {payment.cardType} ({payment.cardLast4})
              </div>
              
            )}

{/* බිල්පතේ යටම කොටස */}
<div style={{ borderBottom: `1px solid ${isDarkMode ? '#131212' : '#000'}`, paddingBottom: "10px" }}>

  {/* 🌟 Points විස්තර සහ අවුරුද්දේ දෙසැම්බර් 31 කල් ඉකුත් වන දිනය ලෙස දැක්වීම */}
  {phone && phone.trim().length > 0 && (
    <div style={{ marginTop: "10px", borderTop: `1px dashed ${isDarkMode ? '#555' : '#000'}`, paddingTop: "8px", fontSize: "12px", textAlign: "left" }}>
      <div><strong>Points Of This Bill:</strong> +{typeof pointsEarned !== 'undefined' ? pointsEarned : Math.floor(total / 1000)}</div>
      <div><strong>Your Total Point:</strong> {Number(typeof customerTotalPoints !== 'undefined' ? customerTotalPoints : (customerPoints || 0)) + Number(typeof pointsEarned !== 'undefined' ? pointsEarned : Math.floor(total / 100))}</div>
      <div style={{ fontSize: "11px", color: isDarkMode ? '#aaa' : '#0e0d0d' }}>
        <strong>(Your Total Point Expire:</strong> {new Date().getFullYear()}/12/31<strong>)</strong>
      </div>
    </div>
  )}

  {/* 🌟 මෙම බිල්පතේ ණය සහ මුළු ණය (Receipt Credit Summary) */}
  {(() => {
    const method = printReceiptData?.paymentMethod ?? paymentMethod;
    if (method === "Card") return null;

    const cashPaid = Number(printReceiptData?.cashGiven ?? payment?.cash ?? 0);
    const billAmt = Number(printReceiptData?.total ?? total ?? 0);
    const balAmt = Number(printReceiptData?.balance ?? (cashPaid - billAmt));

    const rawBillCred = Number(printReceiptData?.creditAmount ?? receiptBillCredit ?? 0);
    const thisBillCredit = rawBillCred > 0 ? rawBillCred : (balAmt < 0 ? Math.abs(balAmt) : 0);

    const rawTotalCred = Number(printReceiptData?.totalCredit ?? receiptTotalCredit ?? 0);
    const totalCreditAmt = Math.max(rawTotalCred, thisBillCredit);

    if (thisBillCredit <= 0 && totalCreditAmt <= 0) return null;

    return (
      <div
        style={{
          marginTop: "8px",
          paddingTop: "6px",
          borderTop: `1px dashed ${isDarkMode ? '#555' : '#000'}`,
          fontSize: "12px",
          lineHeight: "1.45",
          textAlign: "left",
        }}
      >
        <div>
          මෙම බිල්පතේ ඔබේ ණය මුදල :{" "}
          <strong>{thisBillCredit.toFixed(2)}</strong>
        </div>
        <div>
          ඔබගේ මුළු ණය මුදල :{" "}
          <strong>{totalCreditAmt.toFixed(2)}</strong>
        </div>
      </div>
    );
  })()}

  {isDuplicate && (
    <div style={{ textAlign: "center", fontWeight: "bold", margin: "10px 0", fontSize: "14px" }}>
      *** DUPLICATE COPY ***
    </div>
  )}

  {/* 🙏 ස්තූතියි සහ POS Footer කොටස (හැමදේටම යටින්) */}
  <div style={{ textAlign: "center", marginTop: "10px", paddingTop: "8px", borderTop: `1px dashed ${isDarkMode ? '#555' : '#000'}` }}>
    <h2 style={{ fontFamily: "'Poppins', sans-serif", fontWeight: "bold", fontSize: "20px", color: isDarkMode ? '#fff' : '#000', margin: "0 0 5px 0" }}>
      {lang === "si" ? "ස්තුතියි.නැවත එන්න" : "Thank You.Come Again."}
    </h2>
    <p style={{ fontFamily: "'Iskoola Pota', sans-serif", fontSize: "10px", color: isDarkMode ? '#ddd' : '#000', lineHeight: "1.4", margin: "0" }}>
      POS SYSTEM by @ Layer.lk 0768930288.
    </p>
  </div>

</div>
          </div>
        </div>
      </div>



      
      {/* දකුණු පැත්තේ ක්‍රියාකාරී බොත්තම් (Action Buttons) */}
<div style={{ display: "flex", flexDirection: "column", gap: "10px", height: "fit-content", width: "220px" }}>
  {/* බිල්පත් සෙවීමට ඇති බොත්තම */}
  {!searchedBill && (
    <button
      onClick={() => setSearchMode(!searchMode)}
      style={{
        padding: "15px",
        backgroundColor: "#27ae60",
        color: "white",
        border: "none",
        cursor: "pointer",
        borderRadius: "4px",
      }}
    >
      Search Bill [Ctrl+S]
    </button>
  )}

  {searchMode && (
    <div
      style={{
        backgroundColor: "#dcdcdc",
        border: "2px solid #3498db",
        borderRadius: "12px",
        padding: "18px",
        boxShadow: "0 6px 16px rgba(0,0,0,0.25)",
        width: "280px",
        position: "absolute",
        zIndex: 1000,
        top: "120px",
      }}
    >
      <div
        style={{
          textAlign: "center",
          fontWeight: "bold",
          fontSize: "18px",
          marginBottom: "15px",
          color: "#000",
          fontFamily: "sans-serif",
        }}
      >
        Search Bill
      </div>

      <input
        ref={searchInputRef}
        type="text"
        placeholder="Enter Bill No"
        value={searchBillNo}
        onChange={(e) => setSearchBillNo(e.target.value)}
        onFocus={() => setSearchFocusStep(0)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            setSearchFocusStep(1);
          }
        }}
        style={{
          width: "100%",
          padding: "10px 12px",
          boxSizing: "border-box",
          background: "#ffffff",
          color: "#000",
          border: searchFocusStep === 0 ? "2px solid #2980b9" : "1px solid #777",
          borderRadius: "2px",
          marginBottom: "15px",
          fontSize: "14px",
          outline: "none",
        }}
      />

      <div style={{ display: "flex", gap: "10px" }}>
        <button
          ref={searchBtnRef}
          onClick={handleBillSearch}
          onFocus={() => setSearchFocusStep(1)}
          style={{
            flex: 1,
            padding: "10px",
            backgroundColor: "#27ae60",
            color: "white",
            border: searchFocusStep === 1 ? "3px solid #111" : "none",
            cursor: "pointer",
            borderRadius: "2px",
            fontWeight: "bold",
            fontSize: "14px",
            outline: "none",
          }}
        >
          Search
        </button>
        <button
          ref={exitBtnRef}
          onClick={() => {
            setSearchMode(false);
            setSearchFocusStep(0);
          }}
          onFocus={() => setSearchFocusStep(2)}
          style={{
            flex: 1,
            padding: "10px",
            backgroundColor: "#e74c3c",
            color: "white",
            border: searchFocusStep === 2 ? "3px solid #111" : "none",
            cursor: "pointer",
            borderRadius: "2px",
            fontWeight: "bold",
            fontSize: "14px",
            outline: "none",
          }}
        >
          Exit
        </button>
      </div>
    </div>
  )}

  <button
    onClick={() => setLang(lang === "si" ? "en" : "si")}
    style={{
      padding: "15px",
      backgroundColor: "#9b59b6",
      color: "white",
      border: "none",
      cursor: "pointer",
      borderRadius: "4px",
    }}
  >
    {lang === "si" ? "English" : "සිංහල"} [Ctrl+L]
  </button>

  {/* කිසිම item එකක් නැතිව Next එබූ විට පෙන්වන ලස්සන Error Notification එක */}
  {errorMsg && (
    <div
      style={{
        backgroundColor: "#ff4d4d",
        color: "white",
        padding: "10px 15px",
        borderRadius: "6px",
        margin: "10px 0",
        textAlign: "center",
        fontWeight: "bold",
        fontSize: "14px",
        boxShadow: "0 4px 6px rgba(0,0,0,0.1)",
        transition: "all 0.3s ease",
      }}
    >
      {errorMsg}
    </div>
  )}

  {!searchedBill && (
    <button
      onClick={handleNextBill}
      style={{
        padding: "15px",
        backgroundColor: "orange",
        color: "white",
        border: "none",
        cursor: "pointer",
        borderRadius: "4px",
      }}
    >
      NEXT [Ctrl+N]
    </button>
  )}

  <button
    onClick={clearBill}
    style={{
      padding: "15px",
      backgroundColor: "#e74c3c",
      color: "white",
      border: "none",
      cursor: "pointer",
      borderRadius: "4px",
    }}
  >
    Clear Bill [Ctrl+C]
  </button>

  {searchedBill && (
    <button
      onClick={handleRePrint}
      style={{
        padding: "15px",
        backgroundColor: "#ebe718",
        color: "#000",
        border: "none",
        cursor: "pointer",
        borderRadius: "4px",
        fontWeight: "bold",
      }}
    >
      Re Print [Ctrl+D]
    </button>
  )}

  {/* HOLD BILL බටන් එක */}
  <button
    onClick={handleHoldBill}
    style={{
      padding: "15px",
      backgroundColor: "#3498db",
      color: "white",
      border: "none",
      cursor: "pointer",
      borderRadius: "4px",
      fontWeight: "bold",
      margin: "5px 0",
    }}
  >
    HOLD BILL [Ctrl+H]⏸️
  </button>

  {/* හෝල්ඩ් කළ බිල්පත් ඇත්නම් පමණක් 'HELD BILLS' බොත්තම පෙන්වීම */}
  {heldBills.length > 0 && (
    <button
      onClick={() => setShowHeldModal(true)}
      style={{
        padding: "15px",
        backgroundColor: "#9b59b6",
        color: "white",
        border: "none",
        cursor: "pointer",
        borderRadius: "4px",
        fontWeight: "bold",
        margin: "5px 0",
      }}
    >
      HELD BILLS [Ctrl+U] ({heldBills.length}) 📂
    </button>
  )}
{/* ITEM RETURN බටන් එක */}
<button
  type="button"
  onClick={() => setIsReturnModalOpen((prev) => !prev)}
  style={{
    padding: "15px",
    backgroundColor: "#e67e22",
    color: "white",
    border: "none",
    cursor: "pointer",
    borderRadius: "4px",
    fontWeight: "bold",
    margin: "5px 0",
  }}
>
  Item Return [Ctrl+I] ↩️
</button>

{/* SERVICE බටන් එක */}
<button
  type="button"
  onClick={() => setIsServiceModalOpen(true)}
  style={{
    padding: "15px",
    backgroundColor: "#f1c40f",
    color: "#111",
    border: "none",
    cursor: "pointer",
    borderRadius: "4px",
    fontWeight: "bold",
    margin: "5px 0",
  }}
>
  Service [Ctrl+K]
</button>

{/* Item Return Modal */}
<ItemReturnModal
  isOpen={isReturnModalOpen}
  onClose={() => setIsReturnModalOpen(false)}
  cashier={cashier}
/>

{/* Service Price Modal */}
<ServicePriceModal
  isOpen={isServiceModalOpen}
  onClose={() => setIsServiceModalOpen(false)}
  onAddServices={(newServices) => {
    setServiceItems((prev) => [...prev, ...newServices]);
  }}
  isDarkMode={isDarkMode}
/>
</div>
    </div>

{/* ගෙවීම් කිරීමේ මොඩල් කවුළුව (Payment Modal) */}
{showModal && (
  <div style={{ position: "fixed", top: "20%", left: "33%", background: isDarkMode ? '#1e1e1e' : '#fff', color: isDarkMode ? '#fff' : '#000', padding: "30px", border: `2px solid ${isDarkMode ? '#555' : '#333'}`, zIndex: 100, boxShadow: "0 4px 10px rgba(0,0,0,0.3)", borderRadius: '8px', width: '380px' }}>
    
    {/* 🌟 1. පාරිභෝගික දුරකථන අංකය (Customer Phone Input) */}
    <div style={{ marginBottom: "12px", padding: "10px", background: isDarkMode ? '#2a2a2a' : '#f1f2f6', borderRadius: '6px', border: "1px solid #ccc" }}>
      <label style={{ display: "block", fontSize: "12px", fontWeight: "bold", marginBottom: "4px" }}>
        {lang === "si" ? "පාරිභෝගික දුරකථන අංකය (Loyalty Phone):" : "Customer Phone:"}
      </label>
      
      <input
        ref={phoneInputRef}
        id="phoneInputBox"
        type="text"
        placeholder="උදා: 0712345678"
        value={phone || ""}
        onChange={(e) => setPhone(e.target.value)}
        onFocus={() => setActiveModalField("phone")}
        onBlur={() =>
          setActiveModalField((prev) => (prev === "phone" ? null : prev))
        }
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            setModalStep(0);
            const cashCardDiv = document.getElementById("cashCardContainerDiv");
            if (cashCardDiv) cashCardDiv.focus();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            if (vehicleInputRef.current) {
              vehicleInputRef.current.focus();
              vehicleInputRef.current.select();
            } else if (customerPoints > 0 && redeemInputRef.current) {
              redeemInputRef.current.focus();
              redeemInputRef.current.select();
            } else {
              const cashCardDiv = document.getElementById("cashCardContainerDiv");
              if (cashCardDiv) cashCardDiv.focus();
            }
          }
        }}
        style={{
          width: "100%",
          padding: "8px",
          boxSizing: "border-box",
          background: isDarkMode ? "#333" : "#fff",
          color: isDarkMode ? "#fff" : "#000",
          border: "1px solid #77f",
          borderRadius: "4px",
          ...getFocusStyle("phone"),
        }}
      />
    </div>

    {/* 🌟 1B. වාහන අංකය (Vehicle Number Input) */}
    <div style={{ marginBottom: "15px", padding: "10px", background: isDarkMode ? '#2a2a2a' : '#f1f2f6', borderRadius: '6px', border: "1px solid #ccc" }}>
      <label style={{ display: "block", fontSize: "12px", fontWeight: "bold", marginBottom: "4px" }}>
        {lang === "si" ? "වාහන අංකය:" : "Vehicle Number:"}
      </label>
      
      <input
        ref={vehicleInputRef}
        id="vehicleNumberInputBox"
        type="text"
        placeholder="උදා: BDK3461"
        value={vehicleNo || ""}
        onChange={(e) => setVehicleNo(e.target.value.toUpperCase())}
        onFocus={() => setActiveModalField("vehicle")}
        onBlur={() =>
          setActiveModalField((prev) => (prev === "vehicle" ? null : prev))
        }
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.stopPropagation();
            setModalStep(0);
            const cashCardDiv = document.getElementById("cashCardContainerDiv");
            if (cashCardDiv) cashCardDiv.focus();
          } else if (e.key === "ArrowDown") {
            e.preventDefault();
            if (customerPoints > 0 && redeemInputRef.current) {
              redeemInputRef.current.focus();
              redeemInputRef.current.select();
            } else {
              const cashCardDiv = document.getElementById("cashCardContainerDiv");
              if (cashCardDiv) cashCardDiv.focus();
            }
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            if (phoneInputRef.current) {
              phoneInputRef.current.focus();
              phoneInputRef.current.select();
            }
          }
        }}
        style={{
          width: "100%",
          padding: "8px",
          boxSizing: "border-box",
          background: isDarkMode ? "#333" : "#fff",
          color: isDarkMode ? "#fff" : "#000",
          border: "1px solid #77f",
          borderRadius: "4px",
          textTransform: "uppercase",
          ...getFocusStyle("vehicle"),
        }}
      />
    </div>

   {/* 🌟 2. Loyalty Points සහ Redeem Section එක */}
   {phone && phone.trim().length > 0 && (
     <div style={{ backgroundColor: isDarkMode ? "#292929" : "#eef2f7", padding: "12px", borderRadius: "6px", marginBottom: "15px", border: "1px solid #4a90e2" }}>
       <p style={{ margin: "0 0 8px 0", color: "#f39c12", fontSize: "13px", fontWeight: "bold" }}>
         ⭐ Available Loyalty Points: {customerPoints} (Rs. {customerPoints}.00)
       </p>
       
       {customerPoints > 0 && redeemedDiscount === 0 && (
         <div style={{ display: "flex", gap: "8px" }}>
           <input
             ref={redeemInputRef}
             id="pointsRedeemInputBox"
             type="number"
             placeholder="Points to redeem..."
             value={redeemPointsInput}
             onChange={(e) => setRedeemPointsInput(e.target.value)}
             onFocus={() => setActiveModalField("pointsInput")}
             onBlur={() =>
               setActiveModalField((prev) =>
                 prev === "pointsInput" ? null : prev
               )
             }
             onKeyDown={(e) => {
               if (e.key === "ArrowRight") {
                 e.preventDefault();
                 const redeemBtn = document.getElementById("redeemActionButton");
                 if (redeemBtn) redeemBtn.focus();
               } else if (e.key === "ArrowDown") {
                 e.preventDefault();
                 const cashCardDiv = document.getElementById("cashCardContainerDiv");
                 if (cashCardDiv) cashCardDiv.focus();
               } else if (e.key === "ArrowUp") {
                 e.preventDefault();
                 if (vehicleInputRef.current) {
                   vehicleInputRef.current.focus();
                   vehicleInputRef.current.select();
                 } else if (phoneInputRef.current) {
                   phoneInputRef.current.focus();
                   phoneInputRef.current.select();
                 }
               } else if (e.key === "Enter") {
                 e.preventDefault();
                 if (
                   redeemPointsInput &&
                   redeemPointsInput.trim() !== "" &&
                   parseInt(redeemPointsInput) > 0
                 ) {
                   handleRedeemPoints();
                 }
                 if (cashInputRef.current) {
                   cashInputRef.current.focus();
                   cashInputRef.current.select();
                 }
               }
             }}
             style={{
               padding: "6px",
               width: "140px",
               borderRadius: "4px",
               background: isDarkMode ? "#333" : "#fff",
               color: isDarkMode ? "#fff" : "#000",
               border: "1px solid #77f",
               fontSize: "13px",
               ...getFocusStyle("pointsInput"),
             }}
           />

           {/* 🌟 Redeem Button එක */}
           <button
             id="redeemActionButton"
             type="button"
             onFocus={() => setActiveModalField("redeemBtn")}
             onBlur={() =>
               setActiveModalField((prev) => (prev === "redeemBtn" ? null : prev))
             }
             onClick={() => {
               handleRedeemPoints();
               if (cashInputRef.current) {
                 cashInputRef.current.focus();
                 cashInputRef.current.select();
               }
             }}
             onKeyDown={(e) => {
               if (e.key === "Enter" || e.key === " ") {
                 e.preventDefault();
                 handleRedeemPoints();
                 if (cashInputRef.current) {
                   cashInputRef.current.focus();
                   cashInputRef.current.select();
                 }
               } else if (e.key === "ArrowUp") {
                 e.preventDefault();
                 if (redeemInputRef.current) {
                   redeemInputRef.current.focus();
                   redeemInputRef.current.select();
                 }
               } else if (e.key === "ArrowDown") {
                 e.preventDefault();
                 const cashCardDiv = document.getElementById("cashCardContainerDiv");
                 if (cashCardDiv) cashCardDiv.focus();
               }
             }}
             style={{
               padding: "6px 12px",
               background: "#e74c3c",
               color: "#fff",
               border: "none",
               borderRadius: "4px",
               cursor: "pointer",
               fontWeight: "bold",
               fontSize: "12px",
               ...getFocusStyle("redeemBtn"),
             }}
           >
             Redeem
           </button>
         </div>
       )}

       {redeemedDiscount > 0 && (
         <div style={{ color: "#2ecc71", fontSize: "13px", marginTop: "5px", fontWeight: "bold", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
           <span>✔ Discount: - Rs. {redeemedDiscount}.00</span>
           <button 
             onClick={() => { setRedeemedDiscount(0); setRedeemPointsInput(""); }}
             style={{ background: "transparent", color: "#e74c3c", border: "none", cursor: "pointer", textDecoration: "underline", fontSize: "12px" }}
           >
             Cancel
           </button>
         </div>
       )}
     </div>
   )}

    {/* මුළු මුදල පෙන්වන ප්‍රධාන ශීර්ෂය */}
    <h3 style={{ margin: "0 0 15px 0" }}>
      {lang === "si" ? "මුළු මුදල:" : "Total Amount:"} Rs. {total.toFixed(2)}
    </h3>
    
{/* ගෙවීම් ක්‍රමය තෝරාගැනීමේ ටැබ් (Cash / Card) - Highlight පාලනය */}
    <div 
      id="cashCardContainerDiv"
      tabIndex="0"
      onFocus={() => {
        setCashMethodSelected(true);
        setActiveModalField("cashCard");
      }}
      onBlur={() => setActiveModalField((prev) => (prev === "cashCard" ? null : prev))}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          const pointsInput = document.getElementById("pointsRedeemInputBox");
          if (pointsInput && customerPoints > 0) {
            pointsInput.focus();
            pointsInput.select();
          } else if (phoneInputRef.current) {
            phoneInputRef.current.focus();
            phoneInputRef.current.select();
          } else {
            const phoneEl = document.getElementById("loyaltyPhoneInputBox");
            if (phoneEl) {
              phoneEl.focus();
              phoneEl.select();
            }
          }
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          if (paymentMethod === "Card") {
            setModalStep(0);
            setTimeout(() => {
              const typeBox = document.getElementById("cardTypeSelectBox");
              if (typeBox) typeBox.focus();
            }, 30);
          } else if (cashInputRef.current) {
            cashInputRef.current.focus();
            cashInputRef.current.select();
          }
        } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          setCashMethodSelected(true);
          setActiveModalField("cashCard");
          setPaymentMethod(prev => (prev === "Cash" ? "Card" : "Cash"));
        }
      }}
      style={{ display: "flex", gap: "10px", marginBottom: "15px", outline: "none", cursor: "pointer" }}
    >
      {/* Cash Button - Select කළාම පමණක් Yellow Border */}
      <div
        onClick={() => {
          setPaymentMethod("Cash");
          setCashMethodSelected(true);
          setActiveModalField("cashCard");
        }}
        style={{ 
          flex: 1, 
          padding: "10px", 
          textAlign: "center", 
          background: paymentMethod === 'Cash' ? '#0ceb61ef' : '#555', 
          color: "white", 
          borderRadius: '4px', 
          fontWeight: 'bold', 
          border: cashMethodSelected && paymentMethod === 'Cash' ? '3px solid #facc15' : '2px solid transparent',
          boxShadow: cashMethodSelected && paymentMethod === 'Cash' ? '0 0 0 2px rgba(250, 204, 21, 0.35)' : 'none',
          outline: 'none',
          transition: 'all 0.1s ease'
        }}
      >
        💵 Cash {paymentMethod === 'Cash' && ' ◄'}
      </div>

      {/* Card Button - Select කළාම පමණක් Yellow Border */}
      <div
        onClick={() => {
          setPaymentMethod("Card");
          setCashMethodSelected(true);
          setActiveModalField("cashCard");
        }}
        style={{ 
          flex: 1, 
          padding: "10px", 
          textAlign: "center", 
          background: paymentMethod === 'Card' ? '#2980b9' : '#555', 
          color: "white", 
          borderRadius: '4px', 
          fontWeight: 'bold', 
          border: cashMethodSelected && paymentMethod === 'Card' ? '3px solid #facc15' : '2px solid transparent',
          boxShadow: cashMethodSelected && paymentMethod === 'Card' ? '0 0 0 2px rgba(250, 204, 21, 0.35)' : 'none',
          outline: 'none',
          transition: 'all 0.1s ease'
        }}
      >
        💳 Card {paymentMethod === 'Card' && ' ◄'}
      </div>
    </div>

    <p style={{ fontSize: "12px", color: isDarkMode ? '#aaa' : '#666', margin: "0 0 10px 0" }}>💡 (Use Left/Right keys to change method, Enter to proceed)</p>

    {/* මුදල් ගෙවීම් (Cash Payment) කොටස */}
    {paymentMethod === 'Cash' && (
      <>
       <input
          type="number"
          ref={cashInputRef}
          id="cashGivenInputBox"
          placeholder={lang === "si" ? "ගෙවූ මුදල" : "Cash Given"}
          value={payment.cash || ""}
          onChange={(e) => setPayment({ ...payment, cash: e.target.value })}
          onFocus={() => setActiveModalField("cashGiven")}
          onBlur={() =>
            setActiveModalField((prev) => (prev === "cashGiven" ? null : prev))
          }
          onKeyDown={(e) => {
            if (e.key === "ArrowUp") {
              e.preventDefault();
              e.stopPropagation();
              const cashCardDiv = document.getElementById("cashCardContainerDiv");
              if (cashCardDiv) {
                cashCardDiv.focus();
              }
            } else if (e.key === "ArrowDown" || e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              setModalStep(4);
              setTimeout(() => {
                const targetBtnId = yesNoSelection === "no" ? "saveOnlyBtn" : "printConfirmBtn";
                const btnEl = document.getElementById(targetBtnId);
                if (btnEl) btnEl.focus();
              }, 20);
            }
          }}
          style={{
            padding: "10px",
            width: "100%",
            margin: "5px 0 10px 0",
            boxSizing: "border-box",
            background: isDarkMode ? "#333" : "#fff",
            color: isDarkMode ? "#fff" : "#000",
            border: "1px solid #555",
            borderRadius: "4px",
            ...getFocusStyle("cashGiven"),
          }}
        />

        <h4 style={{ margin: "5px 0 15px 0" }}>
          {lang === "si" ? "ඉතිරි මුදල:" : "Balance:"}{" "}
          {(Number(payment.cash || 0) - total).toFixed(2)}
        </h4>
      </>
    )}

    {/* කාඩ්පත් ගෙවීම් (Card Payment) කොටස */}
    {paymentMethod === 'Card' && (
      <div style={{ margin: "10px 0 15px 0", display: "flex", flexDirection: "column", gap: "8px" }}>
        
        {/* 1. කාඩ්පත් වර්ගය පෙන්වන කොටස */}
        <div
          id="cardTypeSelectBox"
          tabIndex="0"
          onClick={() => {
            setModalStep(0);
            setPayment((prev) => ({
              ...prev,
              cardType: prev.cardType === "Debit Card" ? "Credit Card" : "Debit Card",
            }));
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
              e.preventDefault();
              e.stopPropagation();
              setModalStep(0);
              setPayment((prev) => ({
                ...prev,
                cardType: prev.cardType === "Debit Card" ? "Credit Card" : "Debit Card",
              }));
            } else if (e.key === "ArrowDown" || e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              setModalStep(2);
              setShowBankDropdown(true);
              setTimeout(() => {
                const bankBox = document.getElementById("cardBankSelectBox");
                if (bankBox) bankBox.focus();
              }, 30);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              e.stopPropagation();
              const cashCardDiv = document.getElementById("cashCardContainerDiv");
              if (cashCardDiv) cashCardDiv.focus();
            }
          }}
          style={{
            padding: "10px",
            background: isDarkMode ? "#333" : "#2980b9",
            borderRadius: "4px",
            border: modalStep === 0 ? "2px solid yellow" : "1px solid #555",
            display: "flex",
            justifyContent: "space-between",
            color: "#fff",
            cursor: "pointer",
            outline: "none",
          }}
        >
          <span>💳 Type: <b>{payment.cardType || "Credit Card"}</b></span>
          <span style={{ fontSize: "12px", color: isDarkMode ? "#aaa" : "#e0e0e0" }}>(Press Left/Right)</span>
        </div>

        {/* 2. බැංකුව තෝරාගැනීමේ කොටස */}
        <div style={{ position: "relative" }}>
          <div
            id="cardBankSelectBox"
            tabIndex="0"
            onClick={() => {
              setModalStep(2);
              setShowBankDropdown(!showBankDropdown);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                e.stopPropagation();
                if (!showBankDropdown) {
                  setShowBankDropdown(true);
                } else if (Array.isArray(popularBanks) && popularBanks.length > 0) {
                  setBankSelectedIndex((prev) =>
                    typeof prev === "number" ? (prev + 1) % popularBanks.length : 0
                  );
                }
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                e.stopPropagation();
                if (showBankDropdown && Array.isArray(popularBanks) && popularBanks.length > 0) {
                  setBankSelectedIndex((prev) =>
                    typeof prev === "number"
                      ? (prev - 1 + popularBanks.length) % popularBanks.length
                      : 0
                  );
                } else {
                  setShowBankDropdown(false);
                  setModalStep(0);
                  const typeBox = document.getElementById("cardTypeSelectBox");
                  if (typeBox) typeBox.focus();
                }
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setShowBankDropdown(false);
                setModalStep(0);
                const typeBox = document.getElementById("cardTypeSelectBox");
                if (typeBox) typeBox.focus();
              } else if (e.key === "Enter") {
                e.preventDefault();
                e.stopPropagation();
                if (Array.isArray(popularBanks) && popularBanks.length > 0) {
                  const chosenBank =
                    popularBanks[typeof bankSelectedIndex === "number" ? bankSelectedIndex : 0] ||
                    popularBanks[0];
                  setPayment((prev) => ({ ...prev, bankName: chosenBank }));
                }
                setShowBankDropdown(false);
                setModalStep(3);
                setTimeout(() => {
                  const last4El = document.getElementById("cardLast4InputBox");
                  if (last4El) {
                    last4El.disabled = false;
                    last4El.focus();
                    last4El.select();
                  }
                }, 30);
              }
            }}
            style={{ padding: "10px", background: isDarkMode ? '#333' : '#2980b9', color: '#fff', border: modalStep === 2 ? '2px solid yellow' : '1px solid #555', borderRadius: '4px', cursor: "pointer", fontWeight: 'bold', outline: "none" }}
          >
            {payment.bankName ? `🏦 ${payment.bankName}` : "🏦 Select Bank (Press Down Arrow)"}
          </div>

          {/* බැංකු ලැයිස්තුව */}
          {showBankDropdown && (
            <div style={{ position: "absolute", top: "100%", left: 0, width: "100%", background: isDarkMode ? '#222' : '#fff', border: "1px solid #555", zIndex: 10, overflowY: "auto", boxShadow: "0 4px 8px rgba(0,0,0,0.3)" }}>
              {popularBanks.map((bank, index) => (
                <div 
                  key={bank}
                  onClick={() => {
                    setPayment({ ...payment, bankName: bank });
                    setShowBankDropdown(false);
                    setModalStep(3);
                    setTimeout(() => {
                      const last4El = document.getElementById("cardLast4InputBox");
                      if (last4El) {
                        last4El.disabled = false;
                        last4El.focus();
                        last4El.select();
                      }
                    }, 30);
                  }}
                  style={{ padding: "10px 12px", borderBottom: "1px solid rgba(100,100,100,0.2)", background: index === bankSelectedIndex ? '#2980b9' : 'transparent', color: index === bankSelectedIndex ? '#fff' : (isDarkMode ? '#fff' : '#000'), cursor: "pointer" }}
                >
                  {bank}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* 3. කාඩ්පතේ අග අංක 4 ඇතුළත් කරන කොටස */}
        <input 
          id="cardLast4InputBox"
          ref={(input) => { 
            if (input && modalStep === 3 && document.activeElement !== input) {
              input.focus();
            }
          }}
          type="text" 
          maxLength="4"
          disabled={modalStep !== 3} 
          placeholder={lang === "si" ? "කාඩ්පතේ අග අංක 4 (Last 4 Digits)" : "Last 4 Digits of Card"} 
          value={payment.cardLast4 || ""}
          onChange={(e) => setPayment({ ...payment, cardLast4: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp') {
              e.preventDefault();
              e.stopPropagation();
              setModalStep(2);
              setTimeout(() => {
                const bankBox = document.getElementById("cardBankSelectBox");
                if (bankBox) bankBox.focus();
              }, 30);
            } else if (e.key === 'Enter' || e.key === 'ArrowDown') {
              e.preventDefault();
              e.stopPropagation();
              setModalStep(4); 
            }
          }} 
          style={{ 
            padding: "10px", 
            width: "100%", 
            boxSizing: "border-box", 
            background: isDarkMode ? '#333' : '#2980b9', 
            color: '#fff', 
            border: modalStep === 3 ? '2px solid yellow' : '1px solid #555', 
            borderRadius: '4px',
            opacity: modalStep === 3 ? 1 : 0.85,
            outline: "none"
          }}
          className="custom-white-placeholder"
        />
      </div>
    )}

   {/* බිල්පත් මුද್ರණය කිරීමට හෝ Save කිරීමට අදාළ බොත්තම් (Buttons: Yes / No) */}
    <div
      style={{ display: "flex", gap: "10px", marginTop: "15px" }}
      onKeyDown={(e) => {
        if (e.key === "ArrowUp") {
          e.preventDefault();
          e.stopPropagation();
          if (paymentMethod === "Card") {
            setModalStep(3);
            setTimeout(() => {
              const last4El = document.getElementById("cardLast4InputBox");
              if (last4El) {
                last4El.disabled = false;
                last4El.focus();
                last4El.select();
              }
            }, 30);
          } else if (cashInputRef.current) {
            cashInputRef.current.focus();
            cashInputRef.current.select();
          }
        } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
          e.preventDefault();
          e.stopPropagation();
          setModalStep(4);
          setYesNoSelection((prev) => (prev === "no" ? "yes" : "no"));
        } else if (e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          const shouldPrint = yesNoSelection !== "no";
          if (finishBilling) finishBilling(shouldPrint);
        }
      }}
    >
      
     {/* ඔව් / Print බොත්තම */}
      <button
        id="printConfirmBtn"
        type="button"
        onClick={() => finishBilling && finishBilling(true)}
        onFocus={() => setActiveModalField("printBtn")}
        onBlur={() =>
          setActiveModalField((prev) => (prev === "printBtn" ? null : prev))
        }
        style={{
          flex: 1,
          padding: "10px",
          background:
            modalStep === 4 && yesNoSelection === "yes" ? "#27ae60" : "#229954",
          color: "white",
          border:
            modalStep === 4 && yesNoSelection === "yes"
              ? "3px solid yellow"
              : "1px solid transparent",
          cursor: "pointer",
          borderRadius: "4px",
          fontWeight: "bold",
          transform:
            modalStep === 4 && yesNoSelection === "yes"
              ? "scale(1.02)"
              : "scale(1)",
          transition: "all 0.1s ease",
          ...getFocusStyle("printBtn"),
        }}
      >
        {lang === "si" ? "ඔව් (Print)" : "Yes"}{" "}
        {modalStep === 4 && yesNoSelection === "yes" && " ◄"}
      </button>

      {/* නැත / Save Only බොත්තම */}
      <button
        id="saveOnlyBtn"
        type="button"
        onClick={() => finishBilling && finishBilling(false)}
        onFocus={() => setActiveModalField("saveBtn")}
        onBlur={() =>
          setActiveModalField((prev) => (prev === "saveBtn" ? null : prev))
        }
        style={{
          flex: 1,
          padding: "10px",
          background:
            modalStep === 4 && yesNoSelection === "no" ? "#c0392b" : "#b03a2e",
          color: "white",
          border:
            modalStep === 4 && yesNoSelection === "no"
              ? "3px solid yellow"
              : "1px solid transparent",
          cursor: "pointer",
          borderRadius: "4px",
          fontWeight: "bold",
          transform:
            modalStep === 4 && yesNoSelection === "no"
              ? "scale(1.02)"
              : "scale(1)",
          transition: "all 0.1s ease",
          ...getFocusStyle("saveBtn"),
        }}
      >
        {lang === "si" ? "නැත (Save Only)" : "No"}{" "}
        {modalStep === 4 && yesNoSelection === "no" && " ◄"}
      </button>
    </div>
  </div>
)}


{showHeldModal && (
<div style={{
  position: 'fixed', top: 0, left: 0, width: '100%', height: '100%',
  backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 1000
}}>
  <div style={{ backgroundColor: 'white', padding: '20px', borderRadius: '8px', width: '450px', maxHeight: '80vh', overflowY: 'auto' }}>
    <h3 style={{ marginTop: 0 }}>
      තාවකාලිකව නැවැත්වූ බිල්පත් (Held Bills) 
      <span style={{ fontSize: '12px', color: '#666', display: 'block', marginTop: '4px' }}>
        💡 Up/Down keys භාවිතයෙන් තෝරා Enter ඔබන්න
      </span>
    </h3>
    
    {heldBills.length === 0 ? (
      <p>හෝල්ඩ් කළ බිල්පත් කිසිවක් නැත.</p>
    ) : (
      heldBills.map((hb, index) => {
        const isSelected = index === selectedIndex;
        return (
          <div 
            key={hb.id} 
            onClick={() => handleResumeBill(hb)}
            style={{ 
              border: isSelected ? '2px solid #2980b9' : '1px solid #ddd', 
              backgroundColor: isSelected ? '#ebf5fb' : 'white',
              padding: '12px', 
              margin: '10px 0', 
              borderRadius: '6px', 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center',
              cursor: 'pointer',
              transition: 'all 0.1s ease'
            }}
          >
            <div>
              <p style={{ margin: 0, fontWeight: 'bold', color: isSelected ? '#2980b9' : '#333' }}>
                බිල් අංකය: #{hb.billNumber} {isSelected && '👈'}
              </p>
              <p style={{ margin: '3px 0 0 0', fontSize: '13px', color: '#555' }}>
                වේලාව: {hb.time} | අයිතම: {hb.cartItems.length}
              </p>
            </div>
            <button 
              onClick={(e) => {
                e.stopPropagation();
                handleResumeBill(hb);
              }}
              style={{ 
                padding: '8px 14px', 
                backgroundColor: isSelected ? '#27ae60' : '#2ecc71', 
                color: 'white', 
                border: 'none', 
                borderRadius: '4px', 
                cursor: 'pointer',
                fontWeight: 'bold' 
              }}
            >
              Resume [Enter]
            </button>
          </div>
        );
      })
    )}
    
    <button 
      onClick={() => setShowHeldModal(false)}
      style={{ width: '100%', padding: '10px', backgroundColor: '#e74c3c', color: 'white', border: 'none', borderRadius: '4px', marginTop: '15px', cursor: 'pointer', fontWeight: 'bold' }}
    >
      වසන්න (ESC)
    </button>
  </div>
</div>
)}

{/* Credit Box Modal */}
{showCreditBox && (
  <div
    onKeyDownCapture={(e) => {
      if (
        e.key === "ArrowDown" ||
        e.key === "ArrowUp" ||
        e.key === "ArrowLeft" ||
        e.key === "ArrowRight" ||
        e.key === "Enter"
      ) {
        e.stopPropagation();
      }
    }}
    style={{
      position: "fixed",
      top: 0,
      left: 0,
      width: "100%",
      height: "100%",
      backgroundColor: "rgba(0,0,0,0.45)",
      display: "flex",
      justifyContent: "center",
      alignItems: "center",
      zIndex: 2000,
    }}
  >
    <div
      style={{
        backgroundColor: "#d9d9d9",
        padding: isMobile ? "18px 16px" : "24px 28px",
        borderRadius: "8px",
        width: isMobile ? "calc(100vw - 16px)" : "340px",
        maxWidth: "100%",
        maxHeight: "92vh",
        overflowY: "auto",
        boxSizing: "border-box",
        boxShadow: "0 8px 24px rgba(0,0,0,0.25)",
        fontFamily: "sans-serif",
      }}
    >
      <h3
        style={{
          margin: "0 0 18px 0",
          textAlign: "center",
          fontSize: "20px",
          fontWeight: "bold",
          color: "#111",
        }}
      >
        Credit Box
      </h3>

      {/* 1. Credit Price - කිසිම විදිහකට වෙනස් කරන්න බැරි (Locked / Read-Only) */}
      <div style={{ marginBottom: "14px" }}>
        <label
          style={{
            display: "block",
            fontWeight: "bold",
            fontSize: "14px",
            marginBottom: "5px",
            color: "#111",
          }}
        >
          Credit Price
        </label>
        <input
          type="number"
          step="0.01"
          value={typeof creditPriceInput !== "undefined" ? creditPriceInput : ""}
          readOnly
          disabled
          tabIndex={-1}
          aria-readonly="true"
          style={{
            width: "100%",
            padding: "9px 10px",
            boxSizing: "border-box",
            backgroundColor: "#cccccc",
            border: "1.5px solid #d9534f",
            fontSize: "15px",
            color: "#333",
            cursor: "not-allowed",
            outline: "none",
            userSelect: "none",
            pointerEvents: "none",
          }}
        />
      </div>

      {/* 2. Customer ID - Open වෙනකොටම Focus වේ; ArrowDown / Enter එබුවම Save Highlight වේ */}
      <div style={{ marginBottom: "20px" }}>
        <label
          style={{
            display: "block",
            fontWeight: "bold",
            fontSize: "14px",
            marginBottom: "5px",
            color: "#111",
          }}
        >
          Customer ID
        </label>
        <input
          ref={creditCustomerIdRef}
          type="text"
          placeholder="Phone No or Customer ID"
          value={typeof creditCustomerId !== "undefined" ? creditCustomerId : ""}
          onChange={(e) => setCreditCustomerId(e.target.value)}
          onFocus={() => setCreditFocusedBtn(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              setCreditFocusedBtn("save");
              setTimeout(() => {
                if (creditSaveBtnRef.current) {
                  creditSaveBtnRef.current.focus();
                }
              }, 20);
            }
          }}
          style={{
            width: "100%",
            padding: "9px 10px",
            boxSizing: "border-box",
            backgroundColor: "#e6e6e6",
            border: "1.5px solid #d9534f",
            fontSize: "15px",
            color: "#111",
            outline: "none",
          }}
        />
      </div>

     {/* 3. Save & 4. Exit Buttons */}
{(() => {
  const handleSaveCredit = async () => {
    if (savingCredit) return;
    const cleanCustId = String(creditCustomerId || "").trim();
    const amt = parseFloat(creditPriceInput);
    if (!cleanCustId) {
      showRoundAlert(
        "warning",
        "කරුණාකර Customer ID හෝ Phone Number එක ඇතුළත් කරන්න!"
      );
      if (creditCustomerIdRef.current) {
        creditCustomerIdRef.current.focus();
        creditCustomerIdRef.current.select();
      }
      return;
    }
    if (isNaN(amt) || amt <= 0) {
      showRoundAlert("warning", "නිවැරදි Credit Price එකක් ඇතුළත් කරන්න!");
      return;
    }
          setSavingCredit(true);
          try {
            if (typeof persistBillAndCredit === "function") {
              await persistBillAndCredit(Boolean(pendingPrintFlag), {
                customerId: cleanCustId,
                creditAmount: amt,
                creditPrice: amt,
              });
            }
          } finally {
            setSavingCredit(false);
          }
        };

        const handleExitCredit = () => {
          setCreditFocusedBtn(null);
          setShowCreditBox(false);
          setPendingPrintFlag(false);
        };

        return (
          <div style={{ display: "flex", justifyContent: "space-between", gap: "16px" }}>
            {/* 3. Save */}
            <button
              ref={creditSaveBtnRef}
              type="button"
              disabled={Boolean(savingCredit)}
              onFocus={() => setCreditFocusedBtn("save")}
              onKeyDown={async (e) => {
                if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                  e.preventDefault();
                  e.stopPropagation();
                  setCreditFocusedBtn("exit");
                  setTimeout(() => {
                    if (creditExitBtnRef.current) {
                      creditExitBtnRef.current.focus();
                    }
                  }, 20);
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  e.stopPropagation();
                  setCreditFocusedBtn(null);
                  setTimeout(() => {
                    if (creditCustomerIdRef.current) {
                      creditCustomerIdRef.current.focus();
                      creditCustomerIdRef.current.select();
                    }
                  }, 20);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  await handleSaveCredit();
                }
              }}
              onClick={handleSaveCredit}
              style={{
                flex: 1,
                padding: "9px 12px",
                backgroundColor: "#e6e6e6",
                border:
                  creditFocusedBtn === "save"
                    ? "3px solid #22c55e"
                    : "1.5px solid #d9534f",
                boxShadow:
                  creditFocusedBtn === "save"
                    ? "0 0 0 2px rgba(34, 197, 94, 0.25)"
                    : "none",
                fontWeight: "bold",
                fontSize: "15px",
                cursor: "pointer",
                color: "#111",
                outline: "none",
                transition: "border-color 0.12s ease, box-shadow 0.12s ease",
              }}
            >
              {savingCredit ? "Saving..." : "Save"}
            </button>

            {/* 4. Exit */}
            <button
              ref={creditExitBtnRef}
              type="button"
              onFocus={() => setCreditFocusedBtn("exit")}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                  e.preventDefault();
                  e.stopPropagation();
                  setCreditFocusedBtn("save");
                  setTimeout(() => {
                    if (creditSaveBtnRef.current) {
                      creditSaveBtnRef.current.focus();
                    }
                  }, 20);
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  e.stopPropagation();
                  setCreditFocusedBtn(null);
                  setTimeout(() => {
                    if (creditCustomerIdRef.current) {
                      creditCustomerIdRef.current.focus();
                      creditCustomerIdRef.current.select();
                    }
                  }, 20);
                } else if (e.key === "Enter") {
                  e.preventDefault();
                  e.stopPropagation();
                  handleExitCredit();
                }
              }}
              onClick={handleExitCredit}
              style={{
                flex: 1,
                padding: "9px 12px",
                backgroundColor: "#e6e6e6",
                border:
                  creditFocusedBtn === "exit"
                    ? "3px solid #22c55e"
                    : "1.5px solid #d9534f",
                boxShadow:
                  creditFocusedBtn === "exit"
                    ? "0 0 0 2px rgba(34, 197, 94, 0.25)"
                    : "none",
                fontWeight: "bold",
                fontSize: "15px",
                cursor: "pointer",
                color: "#111",
                outline: "none",
                transition: "border-color 0.12s ease, box-shadow 0.12s ease",
              }}
            >
              Exit
            </button>
          </div>
        );
      })()}
    </div>
  </div>
)}

      {showScanner && (
        <CameraScannerModal
          onClose={() => setShowScanner(false)}
          onScan={(code) => {
            const cleanCode = String(code || "").trim();
            setBarcode(cleanCode);
            setShowSuggestions(true);
            handleBarcodeChange({ target: { value: cleanCode } });
          }}
        />
      )}
    </div>
  );
}

export default Billing;