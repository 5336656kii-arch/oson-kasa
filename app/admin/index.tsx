
import { supabase } from '@/lib/supabase';
import { PRODUCT_CATEGORIES } from '@/constants/PosData';
import {
  getPrinterConfig,
  savePrinterConfig,
  printReceipt,
  discoverWifiDevices,
  testWifiPrinterIp,
  DiscoveredDevice,
} from '@/lib/printReceipt';
import { generateRandomBarcode, printBarcodeLabel } from '@/lib/printBarcode';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    Dimensions,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
    useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';



export default function AdminDashboard() {
  const { width } = useWindowDimensions();
  const IS_DESKTOP = width > 768;

  const insets = useSafeAreaInsets();
  const router = useRouter();
  const params = useLocalSearchParams();
  const [activeTab, setActiveTab] = useState((params.tab as string) || 'Hisobotlar');

  useEffect(() => {
    if (params.tab) {
      setActiveTab(params.tab as string);
    }
  }, [params.tab]);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  useEffect(() => {
    if (showSuccessModal) {
      const timer = setTimeout(() => setShowSuccessModal(false), 2000);
      return () => clearTimeout(timer);
    }
  }, [showSuccessModal]);

  const [adminName, setAdminName] = useState('Administrator');
  const [adminAvatar, setAdminAvatar] = useState('https://ui-avatars.com/api/?name=Admin&background=2563EB&color=fff');
  const avatarInputRef = useRef<any>(null);

  // Printer & Scanner settings state
  const [paperWidth, setPaperWidth] = useState<'58mm' | '80mm'>(() => getPrinterConfig().paperWidth);
  const [autoPrint, setAutoPrint] = useState<boolean>(() => getPrinterConfig().autoPrint);
  const [receiptPhone, setReceiptPhone] = useState<string>(() => getPrinterConfig().shopPhone);
  const [receiptFooter, setReceiptFooter] = useState<string>(() => getPrinterConfig().footerText);
  const [receiptMode, setReceiptMode] = useState<'system' | 'wifi'>(() => getPrinterConfig().receiptMode);
  const [receiptPrinterIp, setReceiptPrinterIp] = useState<string>(() => getPrinterConfig().receiptPrinterIp);
  const [receiptPrinterPort, setReceiptPrinterPort] = useState<string>(() => String(getPrinterConfig().receiptPrinterPort || 9100));
  const [barcodeMode, setBarcodeMode] = useState<'system' | 'wifi'>(() => getPrinterConfig().barcodeMode);
  const [barcodePrinterIp, setBarcodePrinterIp] = useState<string>(() => getPrinterConfig().barcodePrinterIp);
  const [barcodePrinterPort, setBarcodePrinterPort] = useState<string>(() => String(getPrinterConfig().barcodePrinterPort || 9100));
  const [barcodeLabelSize, setBarcodeLabelSize] = useState<'58x40mm' | '40x30mm'>(() => getPrinterConfig().barcodeLabelSize);
  const [isScanningWifi, setIsScanningWifi] = useState(false);
  const [wifiScanStatus, setWifiScanStatus] = useState<string>('');
  const [discoveredDevices, setDiscoveredDevices] = useState<DiscoveredDevice[]>([]);
  const [scannerTestValue, setScannerTestValue] = useState('');

  const handleScanWifiDevices = async () => {
    setIsScanningWifi(true);
    setWifiScanStatus('Wi-Fi tarmog‘idagi printer va qurilmalar qidirilmoqda...');
    try {
      const result = await discoverWifiDevices();
      setDiscoveredDevices(result.devices);
      if (!result.bridgeOnline) {
        setWifiScanStatus(
          "Lokal Wi-Fi Bridge (localhost:5000) ishlamayapti. To'g'ridan-to'g'ri IP (:9100) qidirish uchun do'kon kompyuterida `npm run backend` ni yoqing yoki printer IP manzilini qo'lda kiriting."
        );
      } else if (result.devices.length === 0) {
        setWifiScanStatus('Wi-Fi tarmoqda ochiq printer topilmadi. Printer Wi-Fi ga ulanganini tekshiring.');
      } else {
        setWifiScanStatus(`${result.devices.length} ta qurilma aniqlandi!`);
      }
    } finally {
      setIsScanningWifi(false);
    }
  };

  const [userId, setUserId] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setUserId(user.id);
      } else {
        router.replace('/login');
      }
    });
  }, []);

  useEffect(() => {
    if (userId) {
      loadInitialData();
    }
  }, [userId]);

  const loadInitialData = async () => {
    if (Platform.OS === 'web') {
      const savedName = localStorage.getItem('adminName');
      if (savedName) setAdminName(savedName);
      const savedAvatar = localStorage.getItem('adminAvatar');
      if (savedAvatar) setAdminAvatar(savedAvatar);
    }

    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    if (user.user_metadata?.shop_name) {
      setAdminName(user.user_metadata.shop_name);
    }

    const keySuffix = `_${user.id}`;
    // Load from local storage scoped to user for instant UI rendering
    if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
      try {
        const savedInventory = localStorage.getItem(`products${keySuffix}`);
        const savedStaff = localStorage.getItem(`staff${keySuffix}`);
        const savedExpenses = localStorage.getItem(`expenses${keySuffix}`);
        const savedDebtors = localStorage.getItem(`debtors${keySuffix}`);
        const savedTrx = localStorage.getItem(`transactions${keySuffix}`);
        const savedSales = localStorage.getItem(`salesItems${keySuffix}`);
        if (savedInventory) setInventory(JSON.parse(savedInventory));
        if (savedStaff) setStaff(JSON.parse(savedStaff));
        if (savedExpenses) setExpenses(JSON.parse(savedExpenses));
        if (savedDebtors) setDebtors(JSON.parse(savedDebtors));
        if (savedTrx) setTransactions(JSON.parse(savedTrx));
        if (savedSales) setSalesItems(JSON.parse(savedSales));
      } catch {}
    }

    try {
      // Fetch Products
      const { data: prods, error: prodErr } = await supabase.from('products').select('*').eq('user_id', user.id);
      if (prods && !prodErr) setInventory(prev => prods.length === 0 && prev.length > 0 ? prev : prods);

      // Fetch Staff
      const { data: stf, error: stfErr } = await supabase.from('staff').select('*').eq('user_id', user.id);
      if (stf && !stfErr) setStaff(prev => stf.length === 0 && prev.length > 0 ? prev : stf);

      // Fetch Expenses
      const { data: exp, error: expErr } = await supabase.from('expenses').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (exp && !expErr) setExpenses(prev => exp.length === 0 && prev.length > 0 ? prev : exp);

      // Fetch Debtors
      const { data: dbt, error: dbtErr } = await supabase.from('debtors').select('*').eq('user_id', user.id);
      if (dbt && !dbtErr) setDebtors(prev => dbt.length === 0 && prev.length > 0 ? prev : dbt);

      // Fetch Transactions
      const { data: trx, error: trxErr } = await supabase.from('transactions').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (trx && !trxErr) setTransactions(prev => trx.length === 0 && prev.length > 0 ? prev : trx);

      // Fetch Sales Items
      const { data: si, error: siErr } = await supabase.from('sales_items').select('*').eq('user_id', user.id).order('created_at', { ascending: false });
      if (si && !siErr) setSalesItems(prev => si.length === 0 && prev.length > 0 ? prev : si);
    } catch (err) {
      console.log('Supabase load error:', err);
    } finally {
      setIsLoaded(true);
    }
  };



  const handlePickAvatar = () => {
    if (Platform.OS === 'web') {
      if (avatarInputRef.current) {
        avatarInputRef.current.value = '';
        avatarInputRef.current.onchange = (e: any) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = (ev) => {
            const result = ev.target?.result as string;
            setAdminAvatar(result);
            localStorage.setItem('adminAvatar', result);
          };
          reader.readAsDataURL(file);
        };
        avatarInputRef.current.click();
      }
    }
  };

  // Staff state
  const [staff, setStaff] = useState<any[]>([]);


  // Add Staff Modal state
  const [showAddStaffModal, setShowAddStaffModal] = useState(false);
  const [staffName, setStaffName] = useState('');
  const [staffRole, setStaffRole] = useState('Kassir');
  const [staffPhone, setStaffPhone] = useState('');
  const [editingStaffId, setEditingStaffId] = useState<number | null>(null);
  const [staffImage, setStaffImage] = useState<string | null>(null);
  const staffImageInputRef = useRef<any>(null);

  const handlePickStaffImage = () => {
    if (Platform.OS === 'web') {
      if (staffImageInputRef.current) {
        staffImageInputRef.current.value = '';
        staffImageInputRef.current.onchange = (e: any) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = (ev) => {
            const result = ev.target?.result as string;
            setStaffImage(result);
          };
          reader.readAsDataURL(file);
        };
        staffImageInputRef.current.click();
      }
    }
  };

  const handleSaveStaff = async () => {
    if (!staffName.trim() || !staffPhone.trim()) return;
    
    const { data: { user } } = await supabase.auth.getUser();
    const currentUserId = user?.id || 'local-user';

    const staffData = {
      name: staffName.trim(),
      role: staffRole,
      phone: staffPhone.trim(),
      image: staffImage,
      status: 'Faol',
      user_id: currentUserId
    };

    const tempId = editingStaffId || 'temp-' + Date.now();

    if (editingStaffId) {
      setStaff(prev => prev.map(s => s.id === editingStaffId ? { ...s, ...staffData } : s));
      resetStaffForm();
      try {
        if (typeof editingStaffId === 'number' || !editingStaffId.toString().startsWith('temp-')) {
          await supabase.from('staff').update(staffData).eq('id', editingStaffId);
        }
      } catch {}
    } else {
      const localStaff = { id: tempId, ...staffData, created_at: new Date().toISOString() };
      setStaff(prev => [...prev, localStaff]);
      resetStaffForm();
      try {
        const { data, error } = await supabase.from('staff').insert([staffData]).select();
        if (error) throw error;
        if (data && data[0]) {
          setStaff(prev => prev.map(s => s.id === tempId ? data[0] : s));
        }
      } catch {}
    }
  };

  const resetStaffForm = () => {
    setStaffName('');
    setStaffPhone('');
    setStaffRole('Kassir');
    setStaffImage(null);
    setEditingStaffId(null);
    setShowAddStaffModal(false);
  };

  const handleEditStaffClick = (person: any) => {
    setEditingStaffId(person.id);
    setStaffName(person.name);
    setStaffRole(person.role);
    setStaffPhone(person.phone);
    setStaffImage(person.image || null);
    setShowAddStaffModal(true);
  };

  const handleDeleteStaff = (id: number) => {
    setStaff(prev => prev.filter(s => s.id !== id));
    supabase.from('staff').delete().eq('id', id).then();
  };

  // Inventory state
  const [inventory, setInventory] = useState<any[]>([]);
  const [isInventoryLoading, setIsInventoryLoading] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web' && userId && isLoaded) {
      localStorage.setItem(`products_${userId}`, JSON.stringify(inventory));
    }
  }, [inventory, userId, isLoaded]);

  const [showAddProdModal, setShowAddProdModal] = useState(false);
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('Noutbuklar');
  const [prodPrice, setProdPrice] = useState('');
  const [prodStock, setProdStock] = useState('');
  const [prodCode, setProdCode] = useState('');
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [prodImage, setProdImage] = useState<string | null>(null);
  const prodImageInputRef = useRef<any>(null);

  // Barcode scanner listener when the product modal is open (Web only)
  useEffect(() => {
    if (Platform.OS !== 'web' || !showAddProdModal) return;

    let buffer = '';
    let lastKeyTime = Date.now();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement;
      const isInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');
      const isShtrixInput = target && target.id === 'admin-shtrix-input';
      const isOtherInputFocused = isInput && !isShtrixInput;

      if (isOtherInputFocused) {
        return; // Allow normal typing in name/price/stock
      }

      const currentTime = Date.now();
      const timeDiff = currentTime - lastKeyTime;
      lastKeyTime = currentTime;

      if (e.key === 'Enter') {
        if (buffer.length >= 3) {
          e.preventDefault();
          e.stopPropagation();
          const code = buffer.trim();
          buffer = '';
          setProdCode(code);
        }
        return;
      }

      if (timeDiff > 50) {
        buffer = '';
      }

      if (e.key.length === 1) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [showAddProdModal]);

  const handlePickProdImage = () => {
    if (Platform.OS === 'web') {
      if (prodImageInputRef.current) {
        prodImageInputRef.current.value = '';
        prodImageInputRef.current.onchange = (e: any) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = (ev) => {
            const result = ev.target?.result as string;
            setProdImage(result);
          };
          reader.readAsDataURL(file);
        };
        prodImageInputRef.current.click();
      }
    }
  };

  const handleSaveProduct = async () => {
    if (!prodName.trim() || !prodPrice.trim() || !prodStock.trim()) return;
    
    const { data: { user } } = await supabase.auth.getUser();
    const currentUserId = user?.id || 'local-user';

    const productData = {
      name: prodName.trim(),
      category: prodCategory,
      price: parseInt(prodPrice.toString().replace(/\D/g, ''), 10) || 0,
      stock: parseInt(prodStock.toString().replace(/\D/g, ''), 10) || 0,
      code: prodCode.trim() || Math.floor(Math.random() * 1000000000).toString(),
      image: prodImage || `https://ui-avatars.com/api/?name=${encodeURIComponent(prodName)}&background=0F172A&color=fff&size=200`,
      user_id: currentUserId
    };

    const tempId = editingProdId || 'temp-' + Date.now();

    if (editingProdId) {
      setInventory(prev => prev.map(p => p.id === editingProdId ? { ...p, ...productData } : p));
      resetProdForm();
      try {
        if (typeof editingProdId === 'number' || !editingProdId.toString().startsWith('temp-')) {
          await supabase.from('products').update(productData).eq('id', editingProdId);
        }
      } catch {}
    } else {
      const localProduct = { id: tempId, ...productData, created_at: new Date().toISOString() };
      setInventory(prev => [localProduct, ...prev]);
      resetProdForm();
      try {
        const { data, error } = await supabase.from('products').insert([productData]).select();
        if (error) throw error;
        if (data && data[0]) {
          setInventory(prev => prev.map(p => p.id === tempId ? data[0] : p));
        }
      } catch {}
    }
  };

  const resetProdForm = () => {
    setProdName('');
    setProdPrice('');
    setProdStock('');
    setProdCode('');
    setProdCategory('Noutbuklar');
    setProdImage(null);
    setEditingProdId(null);
    setShowAddProdModal(false);
  };

  const handleEditProdClick = (p: any) => {
    setEditingProdId(p.id);
    setProdName(p.name);
    setProdCategory(p.category);
    setProdPrice(p.price.toString());
    setProdStock(p.stock.toString());
    setProdCode(p.code);
    setProdImage(p.image || null);
    setShowAddProdModal(true);
  };

  const handleDeleteProd = async (id: string) => {
    setInventory(prev => prev.filter(p => p.id !== id));
    await supabase.from('products').delete().eq('id', id);
  };

  // Expenses state
  const [showAddExpModal, setShowAddExpModal] = useState(false);
  const [expTitle, setExpTitle] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] = useState('Boshqa');
  const [editingExpId, setEditingExpId] = useState<number | null>(null);

  const handleSaveExpense = async () => {
    if (!expTitle.trim() || !expAmount.trim()) return;
    
    const { data: { user } } = await supabase.auth.getUser();
    const currentUserId = user?.id || 'local-user';

    const parsedAmount = parseInt(expAmount.toString().replace(/\D/g, ''), 10) || 0;
    const expenseData = {
      title: expTitle.trim(),
      amount: parsedAmount,
      category: expCategory,
      date: new Date().toLocaleDateString('uz-UZ'),
      user_id: currentUserId
    };

    const tempId = editingExpId || 'temp-' + Date.now();

    if (editingExpId) {
      setExpenses(prev => prev.map(e => e.id === editingExpId ? { ...e, ...expenseData } : e));
      resetExpForm();
      try {
        if (typeof editingExpId === 'number' || !editingExpId.toString().startsWith('temp-')) {
          await supabase.from('expenses').update(expenseData).eq('id', editingExpId);
        }
      } catch {}
    } else {
      const localExpense = { id: tempId, ...expenseData, created_at: new Date().toISOString() };
      setExpenses(prev => [localExpense, ...prev]);
      resetExpForm();
      try {
        const { data, error } = await supabase.from('expenses').insert([expenseData]).select();
        if (error) throw error;
        if (data && data[0]) {
          setExpenses(prev => prev.map(e => e.id === tempId ? data[0] : e));
        }
      } catch {}
    }
  };

  const resetExpForm = () => {
    setExpTitle('');
    setExpAmount('');
    setExpCategory('Boshqa');
    setEditingExpId(null);
    setShowAddExpModal(false);
  };

  const handleEditExpClick = (e: any) => {
    setEditingExpId(e.id);
    setExpTitle(e.title);
    setExpAmount(e.amount.toString());
    setExpCategory(e.category);
    setShowAddExpModal(true);
  };

  const handleDeleteExp = async (id: number) => {
    setExpenses(prev => prev.filter(e => e.id !== id));
    await supabase.from('expenses').delete().eq('id', id);
  };

  // Expenses state
  const [expenses, setExpenses] = useState<any[]>([]);

  const [debtors, setDebtors] = useState<any[]>([]);
  const [debtFilter, setDebtFilter] = useState<'all' | 'overdue' | 'approaching' | 'future'>('all');
  const [showFilterOptions, setShowFilterOptions] = useState(false);

  const getDebtorDaysLeft = (debtDate: string) => {
    try {
      if (!debtDate) return 999;
      const parts = debtDate.split('.');
      if (parts.length !== 3) return 999;
      const [day, month, year] = parts.map(Number);
      const deadlineDate = new Date(year, month - 1, day);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const diffTime = deadlineDate.getTime() - today.getTime();
      return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    } catch (e) {
      return 999;
    }
  };

  const filteredDebtors = useMemo(() => {
    return debtors.filter(d => {
      if (debtFilter === 'all') return true;
      const days = getDebtorDaysLeft(d.date);
      if (debtFilter === 'overdue') return days < 0;
      if (debtFilter === 'approaching') return days >= 0 && days <= 7;
      if (debtFilter === 'future') return days > 7;
      return true;
    });
  }, [debtors, debtFilter]);

  const [totalPaidAmount, setTotalPaidAmount] = useState(0);


  const handlePayDebt = async (id: number) => {
    const debtToPay = debtors.find(d => d.id === id);
    if (debtToPay) {
      setTotalPaidAmount(prev => prev + debtToPay.amount);
      await supabase.from('debtors').delete().eq('id', id);
    }
    setDebtors(prev => prev.filter(d => d.id !== id));
  };

  const [showAddDebtModal, setShowAddDebtModal] = useState(false);
  const [debtorName, setDebtorName] = useState('');
  const [debtorPhone, setDebtorPhone] = useState('');
  const [debtAmount, setDebtAmount] = useState('');
  const [debtDate, setDebtDate] = useState('');

  // Pay Debt Modal state
  const [showPayDebtModal, setShowPayDebtModal] = useState(false);
  const [selectedDebtorForPay, setSelectedDebtorForPay] = useState<any>(null);
  const [payAmount, setPayAmount] = useState('');

  const openPayDebtModal = (debtor: any) => {
    setSelectedDebtorForPay(debtor);
    setPayAmount(debtor.amount.toString());
    setShowPayDebtModal(true);
  };

  const handlePartialPayDebt = async () => {
    if (!selectedDebtorForPay) return;
    const paid = parseInt(payAmount.replace(/\D/g, ''), 10) || 0;
    if (paid <= 0) return;

    if (paid >= selectedDebtorForPay.amount) {
      await handlePayDebt(selectedDebtorForPay.id);
    } else {
      const remaining = selectedDebtorForPay.amount - paid;
      setTotalPaidAmount(prev => prev + paid);
      const { error } = await supabase
        .from('debtors')
        .update({ amount: remaining })
        .eq('id', selectedDebtorForPay.id);
      setDebtors(prev => prev.map(d =>
        d.id === selectedDebtorForPay.id ? { ...d, amount: remaining } : d
      ));
    }
    setShowPayDebtModal(false);
    setSelectedDebtorForPay(null);
    setPayAmount('');
  };

  const handleAddDebt = async () => {
    if (!debtorName.trim() || !debtAmount.trim() || !debtDate.trim()) return;
    const [day, month, year] = debtDate.split('.').map(Number);
    const deadlineDate = new Date(year, month - 1, day);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const isOver = deadlineDate < today;

    const { data: { user } } = await supabase.auth.getUser();
    const currentUserId = user?.id || 'local-user';

    const newDebt = {
      name: debtorName.trim(),
      phone: debtorPhone.trim(),
      amount: parseInt(debtAmount.replace(/\D/g, ''), 10) || 0,
      date: debtDate.trim(),
      over: isOver,
      user_id: currentUserId
    };

    const tempId = 'temp-' + Date.now();
    const localDebt = { id: tempId, ...newDebt, created_at: new Date().toISOString() };

    setDebtors(prev => [...prev, localDebt]);
    setDebtorName('');
    setDebtorPhone('');
    setDebtAmount('');
    setDebtDate('');
    setShowAddDebtModal(false);

    try {
      const { data, error } = await supabase.from('debtors').insert([newDebt]).select();
      if (error) throw error;
      if (data && data[0]) {
        setDebtors(prev => prev.map(d => d.id === tempId ? data[0] : d));
      }
    } catch {}
  };

  const [transactions, setTransactions] = useState<any[]>([]);

  const [salesItems, setSalesItems] = useState<any[]>([]);


  useEffect(() => {
    if (Platform.OS === 'web' && userId && isLoaded) {
      localStorage.setItem(`staff_${userId}`, JSON.stringify(staff));
      localStorage.setItem(`expenses_${userId}`, JSON.stringify(expenses));
      localStorage.setItem(`transactions_${userId}`, JSON.stringify(transactions));
      localStorage.setItem(`salesItems_${userId}`, JSON.stringify(salesItems));
      localStorage.setItem(`debtors_${userId}`, JSON.stringify(debtors));
      localStorage.setItem(`totalPaidAmount_${userId}`, totalPaidAmount.toString());
    }
  }, [staff, expenses, transactions, salesItems, debtors, totalPaidAmount, userId]);



  const [chartPeriod, setChartPeriod] = useState('Haftalik');

  const dynamicStats = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    let todaySales = 0, yesterdaySales = 0;
    let todayOrders = 0, yesterdayOrders = 0;
    const todayCustomers = new Set();
    const yesterdayCustomers = new Set();

    transactions.forEach(t => {
      const d = new Date(t.created_at || Date.now());
      if (d >= today) {
        todaySales += t.amount;
        todayOrders++;
        todayCustomers.add(t.customer);
      } else if (d >= yesterday && d < today) {
        yesterdaySales += t.amount;
        yesterdayOrders++;
        yesterdayCustomers.add(t.customer);
      }
    });

    const getTrend = (todayVal: number, yesterdayVal: number) => {
      if (yesterdayVal === 0) return todayVal > 0 ? "+100%" : "0%";
      const diff = todayVal - yesterdayVal;
      const percent = Math.round((diff / yesterdayVal) * 100);
      return percent >= 0 ? `+${percent}%` : `${percent}%`;
    };

    const profit = Math.floor(todaySales * 0.2); // 20% margin
    const yesterdayProfit = Math.floor(yesterdaySales * 0.2);

    return [
      { id: 1, label: "Bugungi savdo", value: `${todaySales.toLocaleString()} so'm`, icon: "cash-outline", color: "#2563EB", trend: getTrend(todaySales, yesterdaySales) },
      { id: 2, label: "Buyurtmalar", value: `${todayOrders} ta`, icon: "cart-outline", color: "#2563EB", trend: getTrend(todayOrders, yesterdayOrders) },
      { id: 3, label: "Mijozlar", value: `${todayCustomers.size} ta`, icon: "people-outline", color: "#2563EB", trend: getTrend(todayCustomers.size, yesterdayCustomers.size) },
      { id: 4, label: "Foyda", value: `${profit.toLocaleString()} so'm`, icon: "trending-up-outline", color: "#28A745", trend: getTrend(profit, yesterdayProfit) },
    ];
  }, [transactions]);

  const chartData = useMemo(() => {
    const data: Record<string, number[]> = {
      'Kunlik': Array(12).fill(0),
      'Haftalik': Array(7).fill(0),
      'Oylik': Array(12).fill(0)
    };
    
    const now = new Date();
    transactions.forEach(t => {
      const d = new Date(t.created_at || Date.now());
      if (chartPeriod === 'Kunlik' && d.getDate() === now.getDate() && d.getMonth() === now.getMonth()) {
        const hourIndex = Math.floor(d.getHours() / 2);
        if (hourIndex >= 0 && hourIndex < 12) data['Kunlik'][hourIndex] += t.amount;
      } else if (chartPeriod === 'Haftalik') {
        const day = d.getDay();
        const idx = day === 0 ? 6 : day - 1; 
        data['Haftalik'][idx] += t.amount;
      } else if (chartPeriod === 'Oylik' && d.getFullYear() === now.getFullYear()) {
        data['Oylik'][d.getMonth()] += t.amount;
      }
    });

    const periodData = data[chartPeriod] || data['Haftalik'];
    const maxVal = Math.max(...periodData, 1);
    return periodData.map(v => v === 0 ? 0 : Math.max(5, Math.round((v / maxVal) * 100)));
  }, [chartPeriod, transactions]);



  const renderOverview = () => (
    <>
      <View style={styles.statsGrid}>
        {dynamicStats.map((stat) => (
          <View key={stat.id} style={styles.statCard}>
            <View style={[styles.statIconContainer, { backgroundColor: stat.color + '10' }]}>
              <Ionicons name={stat.icon as any} size={28} color={stat.color} />
            </View>
            <View style={styles.statInfo}>
              <Text style={styles.statLabelText}>{stat.label}</Text>
              <Text style={[styles.statValueText, { color: stat.id === 4 ? '#28A745' : '#1A1A1A' }]}>{stat.value}</Text>
              <View style={styles.trendContainer}>
                <Ionicons name="trending-up" size={12} color="#28A745" />
                <Text style={styles.trendText}>{stat.trend} o'sish</Text>
              </View>
            </View>
          </View>
        ))}
      </View>

      <View style={styles.contentRow}>
        <View style={[styles.card, styles.chartCard]}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>Savdo dinamikasi</Text>
            <TouchableOpacity 
              style={styles.cardAction}
              onPress={() => {
                const next: Record<string, string> = { 'Kunlik': 'Haftalik', 'Haftalik': 'Oylik', 'Oylik': 'Kunlik' };
                setChartPeriod(prev => next[prev]);
              }}
            >
              <Text style={styles.cardActionText}>{chartPeriod}</Text>
              <Ionicons name="chevron-down" size={14} color="#2563EB" />
            </TouchableOpacity>
          </View>
          <View style={styles.chartPlaceholder}>
            <View style={styles.chartBars}>
               {chartData.map((h, i) => (
                 <View key={i} style={styles.chartBarGroup}>
                    <View style={[styles.chartBar, { height: h + '%', backgroundColor: i === chartData.length - 1 ? '#2563EB' : '#EFF6FF' }]} />
                    <Text style={styles.chartDay}>
                      {chartPeriod === 'Kunlik' ? `${i*2}:00` : 
                       chartPeriod === 'Oylik' ? `${i+1}` :
                       ['Du', 'Se', 'Cho', 'Pa', 'Ju', 'Sha', 'Ya'][i]}
                    </Text>
                 </View>
               ))}
            </View>
          </View>
        </View>

        <View style={[styles.card, styles.activityCard]}>
          <View style={styles.cardHeader}>
            <Text style={styles.cardTitle}>So'nggi savdolar</Text>
            <TouchableOpacity onPress={() => router.push('/admin/sales')}>
              <Text style={styles.cardLink}>Barchasi</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.transactionList}>
            {transactions.map((item) => (
              <View key={item.id} style={styles.transactionItem}>
                <View style={styles.transactionAvatar}>
                  <Text style={styles.transactionAvatarText}>{(item.customer || 'M').charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.transactionInfo}>
                  <Text style={styles.transactionName}>{item.customer}</Text>
                  <Text style={styles.transactionTime}>{item.time}</Text>
                </View>
                <View style={styles.transactionPrice}>
                  <Text style={styles.transactionAmount}>{item.amount.toLocaleString()} so'm</Text>
                  <View style={[
                    styles.statusBadge, 
                    { backgroundColor: item.status === 'Muvaffaqiyatli' ? '#E8F5E9' : item.status === 'Kutilmoqda' ? '#FFF3E0' : '#FFEBEE' }
                  ]}>
                    <Text style={[
                      styles.statusText,
                      { color: item.status === 'Muvaffaqiyatli' ? '#2E7D32' : item.status === 'Kutilmoqda' ? '#EF6C00' : '#C62828' }
                    ]}>
                      {item.status}
                    </Text>
                  </View>
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>

      <View style={styles.quickActions}>
        <Text style={styles.sectionTitle}>Sotilgan mahsulotlar hisoboti</Text>
        <View style={styles.card}>
          <View style={styles.tableHeader}>
            <Text style={[styles.th, { flex: 2 }]}>Mahsulot nomi</Text>
            <Text style={[styles.th, { flex: 1 }]}>Kategoriya</Text>
            <Text style={[styles.th, { flex: 1, textAlign: 'center' }]}>Soni</Text>
            <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Umumiy summa</Text>
          </View>
          {salesItems.map(item => (
            <View key={item.id} style={styles.tr}>
              <Text style={[styles.td, { flex: 2, fontWeight: '600' }]}>{item.name}</Text>
              <Text style={[styles.td, { flex: 1 }]}>{item.category}</Text>
              <Text style={[styles.td, { flex: 1, textAlign: 'center' }]}>{item.quantity} ta</Text>
              <Text style={[styles.td, { flex: 1, textAlign: 'right', fontWeight: 'bold', color: '#28A745' }]}>
                {item.total.toLocaleString()} so'm
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.quickActions}>
        <Text style={styles.sectionTitle}>Tezkor amallar</Text>
        <View style={styles.actionGrid}>
           <QuickAction icon="add-circle-outline" label="Texnika qo'shish" color="#2563EB" onPress={() => setActiveTab('Inventory')} />
           <QuickAction icon="person-add-outline" label="Sotuvchi qo'shish" color="#2563EB" onPress={() => setActiveTab('Staff')} />
           <QuickAction icon="settings-outline" label="Tizim sozlamalari" color="#2563EB" onPress={() => setActiveTab('Settings')} />
        </View>
      </View>
    </>
  );

  const renderStaff = () => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>Xodimlar ro'yxati</Text>
        <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowAddStaffModal(true)}>
          <Ionicons name="add" size={20} color="#fff" />
          <Text style={styles.primaryBtnText}>Yangi xodim</Text>
        </TouchableOpacity>
      </View>

      {/* Add Staff Modal */}
      <Modal
        visible={showAddStaffModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowAddStaffModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingStaffId ? 'Xodimni Tahrirlash' : 'Yangi Xodim Qo\'shish'}</Text>
              <TouchableOpacity onPress={resetStaffForm}>
                <Ionicons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>

            <View style={{ alignItems: 'center', marginBottom: 20 }}>
              <TouchableOpacity onPress={handlePickStaffImage} style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: '#F8F9FA', borderWidth: 1, borderColor: '#eee', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
                {staffImage ? (
                  <Image source={{ uri: staffImage }} style={{ width: 80, height: 80 }} />
                ) : (
                  <>
                    <Ionicons name="camera" size={24} color="#999" />
                    <Text style={{ fontSize: 10, color: '#999', marginTop: 4 }}>Rasm</Text>
                  </>
                )}
              </TouchableOpacity>
              {Platform.OS === 'web' && (
                <input
                  type="file"
                  accept="image/*"
                  ref={staffImageInputRef}
                  style={{ display: 'none' }}
                />
              )}
            </View>

            <Text style={styles.fieldLabel}>F.I.O *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Masalan: Sardor Amanov"
              value={staffName}
              onChangeText={setStaffName}
            />

            <Text style={styles.fieldLabel}>Lavozimi</Text>
            <View style={styles.categoryPicker}>
              {['Kassir', 'Admin', 'Menejer'].map(role => (
                <TouchableOpacity
                  key={role}
                  style={[styles.catChip, staffRole === role && styles.catChipActive]}
                  onPress={() => setStaffRole(role)}
                >
                  <Text style={[styles.catChipText, staffRole === role && styles.catChipTextActive]}>{role}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Telefon raqami *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="+998 90 123 45 67"
              value={staffPhone}
              onChangeText={setStaffPhone}
              keyboardType="phone-pad"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={resetStaffForm}>
                <Text style={styles.cancelBtnText}>Bekor qilish</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, (!staffName || !staffPhone) && styles.saveBtnDisabled]}
                onPress={handleSaveStaff}
              >
                <Ionicons name="checkmark" size={20} color="#fff" />
                <Text style={styles.saveBtnText}>Saqlash</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <View style={styles.tableHeader}>
        <Text style={[styles.th, { flex: 2 }]}>F.I.O</Text>
        <Text style={[styles.th, { flex: 1 }]}>Lavozim</Text>
        <Text style={[styles.th, { flex: 1.5 }]}>Telefon</Text>
        <Text style={[styles.th, { flex: 1 }]}>Holat</Text>
        <Text style={[styles.th, { flex: 0.8, textAlign: 'right' }]}>Amallar</Text>
      </View>
      {staff.map(person => (
        <View key={person.id} style={styles.tr}>
          <View style={[styles.td, { flex: 2, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
            {person.image ? (
              <Image source={{ uri: person.image }} style={{ width: 36, height: 36, borderRadius: 18 }} />
            ) : (
              <View style={styles.miniAvatar}>
                <Text style={styles.miniAvatarText}>{(person.name || '?').charAt(0).toUpperCase()}</Text>
              </View>
            )}
            <Text style={styles.tdTextBold}>{person.name}</Text>
          </View>
          <Text style={[styles.td, { flex: 1 }]}>{person.role}</Text>
          <Text style={[styles.td, { flex: 1.5 }]}>{person.phone}</Text>
          <View style={[styles.td, { flex: 1 }]}>
            <View style={[styles.badge, person.status === 'Faol' ? styles.badgeSuccess : styles.badgeWarning]}>
              <Text style={[styles.badgeText, person.status === 'Faol' ? styles.badgeSuccessText : styles.badgeWarningText]}>{person.status}</Text>
            </View>
          </View>
          <View style={[styles.td, { flex: 0.8, flexDirection: 'row', justifyContent: 'flex-end', gap: 15 }]}>
            <TouchableOpacity onPress={() => handleEditStaffClick(person)}>
              <Ionicons name="pencil-outline" size={20} color="#007BFF" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleDeleteStaff(person.id)}>
              <Ionicons name="trash-outline" size={20} color="#E31E24" />
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </View>
  );

  const renderInventory = () => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>Ombor qoldig'i</Text>
        <View style={styles.headerActionsSmall}>
          <View style={styles.searchBarSmall}>
            <Ionicons name="search" size={16} color="#999" />
            <TextInput placeholder="Mahsulot qidirish..." style={styles.searchInputSmall} />
          </View>
          <TouchableOpacity style={styles.primaryBtnSmall} onPress={() => setShowAddProdModal(true)}>
            <Ionicons name="add" size={18} color="#fff" />
            <Text style={styles.primaryBtnTextSmall}>Yangi mahsulot</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Add Product Modal */}
      <Modal
        visible={showAddProdModal}
        transparent
        animationType="fade"
        onRequestClose={resetProdForm}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingProdId ? 'Mahsulotni Tahrirlash' : 'Yangi Mahsulot Qo\'shish'}</Text>
              <TouchableOpacity onPress={resetProdForm}>
                <Ionicons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>

            <View style={{ alignItems: 'center', marginBottom: 20 }}>
              <TouchableOpacity onPress={handlePickProdImage} style={{ width: 100, height: 100, borderRadius: 16, backgroundColor: '#F8F9FA', borderWidth: 1, borderColor: '#eee', justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }}>
                {prodImage ? (
                  <Image source={{ uri: prodImage }} style={{ width: 100, height: 100 }} />
                ) : (
                  <>
                    <Ionicons name="image-outline" size={32} color="#999" />
                    <Text style={{ fontSize: 12, color: '#999', marginTop: 8 }}>Rasm</Text>
                  </>
                )}
              </TouchableOpacity>
              {Platform.OS === 'web' && (
                <input
                  type="file"
                  accept="image/*"
                  ref={prodImageInputRef}
                  style={{ display: 'none' }}
                />
              )}
            </View>

            <Text style={styles.fieldLabel}>Texnika / Mahsulot nomi *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Masalan: Asus TUF Gaming F15"
              value={prodName}
              onChangeText={setProdName}
            />

            <View style={{ flexDirection: 'row', gap: 15 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Narxi (so'm) *</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="8500000"
                  value={prodPrice}
                  onChangeText={setProdPrice}
                  keyboardType="numeric"
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.fieldLabel}>Soni (miqdori) *</Text>
                <TextInput
                  style={styles.modalInput}
                  placeholder="10"
                  value={prodStock}
                  onChangeText={setProdStock}
                  keyboardType="numeric"
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>Shtrix kod</Text>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 12 }}>
              <TextInput
                nativeID="admin-shtrix-input"
                style={[styles.modalInput, { flex: 1, marginBottom: 0 }]}
                placeholder="Skanerlang yoki yarating"
                value={prodCode}
                onChangeText={setProdCode}
              />
              <TouchableOpacity
                style={{ height: 48, paddingHorizontal: 12, borderRadius: 12, backgroundColor: '#EFF6FF', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: '#BFDBFE' }}
                onPress={() => setProdCode(generateRandomBarcode())}
              >
                <Text style={{ color: '#2563EB', fontWeight: '700', fontSize: 12 }}>Yaratish</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{ height: 48, width: 48, borderRadius: 12, backgroundColor: '#F3F4F6', justifyContent: 'center', alignItems: 'center' }}
                onPress={() => {
                  const codeToPrint = prodCode.trim() || generateRandomBarcode();
                  if (!prodCode.trim()) setProdCode(codeToPrint);
                  printBarcodeLabel({
                    name: prodName.trim() || 'Mahsulot',
                    price: parseInt(prodPrice.replace(/\D/g, ''), 10) || 0,
                    code: codeToPrint,
                  });
                }}
              >
                <Ionicons name="barcode-outline" size={22} color="#1E293B" />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Kategoriya</Text>
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={true} 
              style={{ marginBottom: 20 }}
              contentContainerStyle={{ paddingRight: 30, paddingBottom: 5 }}
            >
              {PRODUCT_CATEGORIES.map(cat => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.catChip, prodCategory === cat && styles.catChipActive, { marginRight: 8 }]}
                  onPress={() => setProdCategory(cat)}
                >
                  <Text style={[styles.catChipText, prodCategory === cat && styles.catChipTextActive]}>{cat}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={resetProdForm}>
                <Text style={styles.cancelBtnText}>Bekor qilish</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, (!prodName || !prodPrice || !prodStock) && styles.saveBtnDisabled]}
                onPress={handleSaveProduct}
              >
                <Ionicons name="checkmark" size={20} color="#fff" />
                <Text style={styles.saveBtnText}>Saqlash</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <View style={styles.tableHeader}>
        <Text style={[styles.th, { flex: 2 }]}>Mahsulot nomi</Text>
        <Text style={[styles.th, { flex: 1 }]}>Kategoriya</Text>
        <Text style={[styles.th, { flex: 1 }]}>Shtrix kod</Text>
        <Text style={[styles.th, { flex: 1 }]}>Narxi</Text>
        <Text style={[styles.th, { flex: 0.8, textAlign: 'center' }]}>Qoldiq</Text>
        <Text style={[styles.th, { flex: 0.8, textAlign: 'right' }]}>Amallar</Text>
      </View>
      {inventory.map(p => (
        <View key={p.id} style={styles.tr}>
          <View style={[styles.td, { flex: 2, flexDirection: 'row', alignItems: 'center', gap: 10 }]}>
            <Image source={{ uri: p.image }} style={styles.tableImage} />
            <Text style={styles.tdTextBold}>{p.name}</Text>
          </View>
          <Text style={[styles.td, { flex: 1 }]}>{p.category}</Text>
          <Text style={[styles.td, { flex: 1, color: '#666' }]}>{p.code}</Text>
          <Text style={[styles.td, { flex: 1 }]}>{(p.price || 0).toLocaleString()} so'm</Text>
          <Text style={[styles.td, { flex: 0.8, textAlign: 'center', fontWeight: 'bold', color: p.stock < 10 ? '#E31E24' : '#28A745' }]}>
            {p.stock} ta
          </Text>
          <View style={[styles.td, { flex: 0.8, flexDirection: 'row', justifyContent: 'flex-end', gap: 12 }]}>
            <TouchableOpacity
              onPress={() =>
                printBarcodeLabel({
                  name: p.name,
                  price: p.price,
                  code: p.code,
                })
              }
            >
              <Ionicons name="barcode-outline" size={18} color="#2563EB" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleEditProdClick(p)}>
              <Ionicons name="pencil-outline" size={18} color="#007BFF" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleDeleteProd(p.id)}>
              <Ionicons name="trash-outline" size={18} color="#E31E24" />
            </TouchableOpacity>
          </View>
        </View>
      ))}
    </View>
  );

  const renderExpenses = () => {
    const totalExpenses = expenses.reduce((sum, exp) => sum + (exp.amount || 0), 0);
    return (
    <View>
      <View style={styles.card}>
         <View style={[styles.cardHeader, { alignItems: 'center', justifyContent: 'space-between' }]}>
          
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Xarajatlar ro'yxati</Text>
          </View>

          {/* Umumiy Xarajat Kartochkasi (O'rtada) */}
          <View style={{ 
            backgroundColor: '#FFF5F5', 
            borderRadius: 16, 
            padding: 12, 
            paddingHorizontal: 24,
            flexDirection: 'row', 
            alignItems: 'center', 
            marginHorizontal: 16
          }}>
             <View style={{ 
               width: 48, 
               height: 48, 
               backgroundColor: '#FFE5E5', 
               borderRadius: 12, 
               justifyContent: 'center', 
               alignItems: 'center', 
               marginRight: 14 
             }}>
               <Ionicons name="wallet-outline" size={24} color="#E31E24" />
             </View>
             <View>
               <Text style={{ fontSize: 14, color: '#666', fontWeight: '600', marginBottom: 2 }}>Umumiy Xarajat Miqdori</Text>
               <Text style={{ fontSize: 22, color: '#E31E24', fontWeight: 'bold' }}>{totalExpenses.toLocaleString()} so'm</Text>
             </View>
          </View>

          <View style={{ flex: 1, alignItems: 'flex-end' }}>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowAddExpModal(true)}>
              <Ionicons name="add" size={20} color="#fff" />
              <Text style={styles.primaryBtnText}>Xarajat qo'shish</Text>
            </TouchableOpacity>
          </View>

        </View>

      {/* Add Expense Modal */}
      <Modal
        visible={showAddExpModal}
        transparent
        animationType="fade"
        onRequestClose={resetExpForm}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editingExpId ? 'Xarajatni Tahrirlash' : 'Yangi Xarajat Qo\'shish'}</Text>
              <TouchableOpacity onPress={resetExpForm}>
                <Ionicons name="close" size={24} color="#333" />
              </TouchableOpacity>
            </View>

            <Text style={styles.fieldLabel}>Xarajat izohi *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Masalan: Ijara haqi"
              value={expTitle}
              onChangeText={setExpTitle}
            />

            <Text style={styles.fieldLabel}>Summa (so'm) *</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="2500000"
              value={expAmount}
              onChangeText={setExpAmount}
              keyboardType="numeric"
            />

            <Text style={styles.fieldLabel}>Kategoriya</Text>
            <ScrollView 
              horizontal 
              showsHorizontalScrollIndicator={true} 
              style={{ marginBottom: 20 }}
              contentContainerStyle={{ paddingRight: 30, paddingBottom: 5 }}
            >
              {['Ijara', 'Kommunal', 'Tovar xaridi', 'Transport', 'Reklama', 'Xizmatlar', 'Boshqa'].map(cat => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.catChip, expCategory === cat && styles.catChipActive, { marginRight: 8 }]}
                  onPress={() => setExpCategory(cat)}
                >
                  <Text style={[styles.catChipText, expCategory === cat && styles.catChipTextActive]}>{cat}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={resetExpForm}>
                <Text style={styles.cancelBtnText}>Bekor qilish</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.saveBtn, (!expTitle || !expAmount) && styles.saveBtnDisabled]}
                onPress={handleSaveExpense}
              >
                <Ionicons name="checkmark" size={20} color="#fff" />
                <Text style={styles.saveBtnText}>Saqlash</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
      <View style={styles.tableHeader}>
        <Text style={[styles.th, { flex: 2 }]}>Izoh</Text>
        <Text style={[styles.th, { flex: 1 }]}>Kategoriya</Text>
        <Text style={[styles.th, { flex: 1 }]}>Sana</Text>
        <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Summa</Text>
        <Text style={[styles.th, { flex: 0.6, textAlign: 'right' }]}>Amallar</Text>
      </View>
      {expenses.map(exp => (
        <View key={exp.id || Math.random().toString()} style={styles.tr}>
          <Text style={[styles.td, { flex: 2, fontWeight: '600' }]}>{exp.title || 'Izohsiz'}</Text>
          <Text style={[styles.td, { flex: 1 }]}>{exp.category || 'Boshqa'}</Text>
          <Text style={[styles.td, { flex: 1, color: '#666' }]}>{exp.date || '-'}</Text>
          <Text style={[styles.td, { flex: 1, textAlign: 'right', fontWeight: 'bold', color: '#E31E24' }]}>
            {(exp.amount || 0).toLocaleString()} so'm
          </Text>
          <View style={[styles.td, { flex: 0.6, flexDirection: 'row', justifyContent: 'flex-end', gap: 12 }]}>
            <TouchableOpacity onPress={() => handleEditExpClick(exp)}>
              <Ionicons name="pencil-outline" size={18} color="#007BFF" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => handleDeleteExp(exp.id)}>
              <Ionicons name="trash-outline" size={18} color="#E31E24" />
            </TouchableOpacity>
          </View>
        </View>
      ))}
      </View>
    </View>
  );
  };

  const renderAnalytics = () => (
    <ScrollView showsVerticalScrollIndicator={false}>
      <View style={styles.analyticsHeader}>
        <View style={styles.periodPicker}>
          {['Kunlik', 'Haftalik', 'Oylik', 'Yillik'].map(p => (
            <TouchableOpacity key={p} style={[styles.periodBtn, p === 'Haftalik' && styles.periodBtnActive]}>
              <Text style={[styles.periodBtnText, p === 'Haftalik' && styles.periodBtnTextActive]}>{p}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity style={styles.exportBtn}>
          <Ionicons name="download-outline" size={20} color="#fff" />
          <Text style={styles.exportBtnText}>Excel yuklash</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.statsGrid}>
        <View style={styles.analyticsStatCard}>
          <Text style={styles.analyticsStatLabel}>Umumiy tushum</Text>
          <Text style={styles.analyticsStatValue}>28,450,000 so'm</Text>
          <View style={styles.analyticsTrend}>
            <Ionicons name="arrow-up" size={14} color="#28A745" />
            <Text style={styles.analyticsTrendText}>+15.2% o'tgan oyga nisbatan</Text>
          </View>
        </View>
        <View style={styles.analyticsStatCard}>
          <Text style={styles.analyticsStatLabel}>Ombor qoldig'i</Text>
          <Text style={styles.analyticsStatValue}>
            {inventory.reduce((sum, p) => sum + p.stock, 0).toLocaleString()} ta
          </Text>
          <View style={styles.analyticsTrend}>
            <Ionicons name="cube-outline" size={14} color="#666" />
            <Text style={styles.analyticsTrendText}>Jami mahsulotlar soni</Text>
          </View>
        </View>
        <View style={styles.analyticsStatCard}>
          <Text style={styles.analyticsStatLabel}>O'rtacha chek</Text>
          <Text style={styles.analyticsStatValue}>85,000 so'm</Text>
          <View style={styles.analyticsTrend}>
            <Ionicons name="arrow-up" size={14} color="#28A745" />
            <Text style={styles.analyticsTrendText}>+4.8% o'tgan oyga nisbatan</Text>
          </View>
        </View>
        <View style={styles.analyticsStatCard}>
          <Text style={styles.analyticsStatLabel}>Yangi mijozlar</Text>
          <Text style={styles.analyticsStatValue}>124 ta</Text>
          <View style={styles.analyticsTrend}>
            <Ionicons name="arrow-up" size={14} color="#28A745" />
            <Text style={styles.analyticsTrendText}>+12.1% o'tgan oyga nisbatan</Text>
          </View>
        </View>
      </View>

      <View style={styles.contentRow}>
        <View style={[styles.card, { flex: 2 }]}>
          <Text style={styles.cardTitle}>Sotuvlar oqimi (Soatbay)</Text>
          <View style={styles.analyticsChartContainer}>
             {[10, 20, 15, 30, 60, 80, 100, 90, 70, 40, 20, 10].map((h, i) => (
               <View key={i} style={styles.analyticsChartBarGroup}>
                  <View style={[styles.analyticsChartBar, { height: h + '%' }]} />
                  <Text style={styles.analyticsChartLabel}>{i + 8}:00</Text>
               </View>
             ))}
          </View>
        </View>
        <View style={[styles.card, { flex: 1 }]}>
          <Text style={styles.cardTitle}>To'lov usullari</Text>
          <View style={styles.paymentMethodsContainer}>
             <View style={styles.paymentMethodItem}>
                <View style={styles.paymentMethodIconBox}><Ionicons name="cash" size={24} color="#28A745" /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.paymentMethodName}>Naqd pul</Text>
                  <View style={styles.progressBarBg}><View style={[styles.progressBarFill, { width: '65%', backgroundColor: '#28A745' }]} /></View>
                </View>
                <Text style={styles.paymentMethodPercent}>65%</Text>
             </View>
             <View style={styles.paymentMethodItem}>
                <View style={[styles.paymentMethodIconBox, { backgroundColor: '#E3F2FD' }]}><Ionicons name="card" size={24} color="#2196F3" /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.paymentMethodName}>Plastik karta</Text>
                  <View style={styles.progressBarBg}><View style={[styles.progressBarFill, { width: '35%', backgroundColor: '#2196F3' }]} /></View>
                </View>
                <Text style={styles.paymentMethodPercent}>35%</Text>
             </View>
          </View>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Eng ko'p sotilgan mahsulotlar</Text>
        <View style={styles.tableHeader}>
           <Text style={[styles.th, { flex: 2 }]}>Mahsulot</Text>
           <Text style={[styles.th, { flex: 1 }]}>Sotilgan</Text>
           <Text style={[styles.th, { flex: 1 }]}>Tushum</Text>
           <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Foyda</Text>
        </View>
        {[
          { name: 'Asus TUF Gaming F15', qty: 18, revenue: '194,400,000', profit: '24,000,000' },
          { name: 'Logitech G102 Sichqoncha', qty: 145, revenue: '46,400,000', profit: '11,200,000' },
          { name: 'Kingston Fury 16GB DDR4', qty: 92, revenue: '47,840,000', profit: '9,600,000' },
          { name: 'Samsung 980 Pro 1TB SSD', qty: 48, revenue: '60,000,000', profit: '12,000,000' },
        ].map((item, idx) => (
          <View key={idx} style={styles.tr}>
            <Text style={[styles.td, { flex: 2, fontWeight: '600' }]}>{item.name}</Text>
            <Text style={[styles.td, { flex: 1 }]}>{item.qty} ta</Text>
            <Text style={[styles.td, { flex: 1 }]}>{item.revenue} so'm</Text>
            <Text style={[styles.td, { flex: 1, textAlign: 'right', color: '#28A745', fontWeight: 'bold' }]}>+{item.profit}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );

  const renderSales = () => (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <Text style={styles.cardTitle}>Savdo tarixi</Text>

      </View>
      <View style={styles.tableHeader}>
        <Text style={[styles.th, { flex: 1 }]}>ID</Text>
        <Text style={[styles.th, { flex: 1.5 }]}>Mijoz</Text>
        <Text style={[styles.th, { flex: 1 }]}>Vaqt</Text>
        <Text style={[styles.th, { flex: 1 }]}>To'lov</Text>
        <Text style={[styles.th, { flex: 1.5, textAlign: 'right' }]}>Summa</Text>
      </View>
      {transactions.map((t, i) => (
        <View key={t.id} style={styles.tr}>
          <Text style={[styles.td, { flex: 1, color: '#999' }]}>#{t.id}</Text>
          <Text style={[styles.td, { flex: 1.5, fontWeight: '600' }]}>{t.customer}</Text>
          <Text style={[styles.td, { flex: 1 }]}>{t.time}</Text>
          <View style={{ flex: 1 }}>
             <View style={[styles.badge, t.method === 'Naqd' ? styles.badgeSuccess : styles.badgeInfo]}>
                <Text style={[styles.badgeText, t.method === 'Naqd' ? styles.badgeSuccessText : styles.badgeInfoText]}>
                  {t.method}
                </Text>
             </View>
          </View>
          <Text style={[styles.td, { flex: 1.5, textAlign: 'right', fontWeight: 'bold' }]}>{t.amount.toLocaleString()} so'm</Text>
        </View>
      ))}
    </View>
  );

  const renderDebtors = () => {
    const overdueCount = debtors.filter(d => getDebtorDaysLeft(d.date) < 0).length;
    const approachingCount = debtors.filter(d => {
      const days = getDebtorDaysLeft(d.date);
      return days >= 0 && days <= 7;
    }).length;
    const farCount = debtors.filter(d => getDebtorDaysLeft(d.date) > 7).length;

    return (
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardTitle}>Qarzdorlar</Text>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TouchableOpacity 
              style={[styles.filterToggleBtn, showFilterOptions && styles.filterToggleBtnActive]} 
              onPress={() => setShowFilterOptions(!showFilterOptions)}
            >
              <Ionicons name="filter" size={20} color={showFilterOptions ? "#fff" : "#E31E24"} />
              <Text style={[styles.filterToggleText, showFilterOptions && { color: '#fff' }]}>Filtrlash</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.primaryBtn} onPress={() => setShowAddDebtModal(true)}>
              <Ionicons name="add" size={20} color="#fff" />
              <Text style={styles.primaryBtnText}>Qarz qo'shish</Text>
            </TouchableOpacity>
          </View>
        </View>

        <Modal
          visible={showAddDebtModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowAddDebtModal(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalBox}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Yangi Qarz Qo'shish</Text>
                <TouchableOpacity onPress={() => setShowAddDebtModal(false)}>
                  <Ionicons name="close" size={24} color="#333" />
                </TouchableOpacity>
              </View>

              <Text style={styles.fieldLabel}>Mijoz F.I.O *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Masalan: Aliyev Vali"
                value={debtorName}
                onChangeText={setDebtorName}
              />

              <Text style={styles.fieldLabel}>Telefon raqami</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="+998 90 123 45 67"
                value={debtorPhone}
                onChangeText={setDebtorPhone}
                keyboardType="phone-pad"
              />

              <Text style={styles.fieldLabel}>Qarz summasi *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="500000"
                value={debtAmount}
                onChangeText={setDebtAmount}
                keyboardType="numeric"
              />

              <Text style={styles.fieldLabel}>To'lash muddati (KK.OO.YYYY) *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="12.05.2026"
                value={debtDate}
                onChangeText={setDebtDate}
              />

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowAddDebtModal(false)}>
                  <Text style={styles.cancelBtnText}>Bekor qilish</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.saveBtn, (!debtorName || !debtAmount || !debtDate) && styles.saveBtnDisabled]}
                  onPress={handleAddDebt}
                >
                  <Ionicons name="checkmark" size={20} color="#fff" />
                  <Text style={styles.saveBtnText}>Saqlash</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Pay Debt Modal */}
        <Modal
          visible={showPayDebtModal}
          transparent
          animationType="fade"
          onRequestClose={() => setShowPayDebtModal(false)}
        >
          <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', alignItems: 'center', padding: 20 }}>
            <View style={{ width: '100%', maxWidth: 440, backgroundColor: '#ffffff', borderRadius: 24, padding: 28, shadowColor: '#000', shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.15, shadowRadius: 30, elevation: 15 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: '#E8F5E9', justifyContent: 'center', alignItems: 'center' }}>
                    <Ionicons name="wallet" size={24} color="#28A745" />
                  </View>
                  <Text style={{ fontSize: 24, fontWeight: '700', color: '#1A1A1A', letterSpacing: -0.5 }}>Qarzni to'lash</Text>
                </View>
                <TouchableOpacity onPress={() => setShowPayDebtModal(false)} style={{ padding: 6, backgroundColor: '#F8F9FA', borderRadius: 20 }}>
                  <Ionicons name="close" size={24} color="#666" />
                </TouchableOpacity>
              </View>

              {selectedDebtorForPay && (
                <>
                  <View style={{ backgroundColor: '#F8FAFC', borderRadius: 16, padding: 20, marginBottom: 24, borderWidth: 1, borderColor: '#E2E8F0' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
                      <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: '#E0F2FE', justifyContent: 'center', alignItems: 'center', marginRight: 16 }}>
                        <Text style={{ fontSize: 22, fontWeight: '700', color: '#0284C7' }}>
                          {(selectedDebtorForPay.name || '?').charAt(0).toUpperCase()}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 13, color: '#64748B', fontWeight: '500', marginBottom: 4 }}>Mijoz (Qarzdor)</Text>
                        <Text style={{ fontSize: 18, color: '#0F172A', fontWeight: '700' }}>{selectedDebtorForPay.name}</Text>
                      </View>
                    </View>
                    
                    <View style={{ height: 1, backgroundColor: '#E2E8F0', marginBottom: 16 }} />
                    
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ fontSize: 15, color: '#64748B', fontWeight: '500' }}>Jami qarz miqdori:</Text>
                      <Text style={{ fontSize: 20, color: '#E31E24', fontWeight: '800' }}>
                        {selectedDebtorForPay.amount.toLocaleString()} so'm
                      </Text>
                    </View>
                  </View>

                  <Text style={{ fontSize: 15, color: '#334155', fontWeight: '600', marginBottom: 10, marginLeft: 4 }}>To'lanadigan summa <Text style={{ color: '#E31E24' }}>*</Text></Text>
                  <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#ffffff', borderRadius: 16, borderWidth: 2, borderColor: payAmount ? '#28A745' : '#E2E8F0', paddingHorizontal: 16, height: 64 }}>
                    <Ionicons name="cash-outline" size={26} color={payAmount ? "#28A745" : "#94A3B8"} style={{ marginRight: 12 }} />
                    <TextInput
                      style={{ flex: 1, height: '100%', fontSize: 24, color: '#0F172A', fontWeight: '700', ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) }}
                      placeholder="0"
                      placeholderTextColor="#CBD5E1"
                      value={payAmount}
                      onChangeText={setPayAmount}
                      keyboardType="numeric"
                      autoFocus
                    />
                    <Text style={{ color: '#64748B', fontSize: 18, fontWeight: '600' }}>so'm</Text>
                  </View>

                  {(() => {
                    const paid = parseInt(payAmount.replace(/\D/g, ''), 10) || 0;
                    const remaining = selectedDebtorForPay.amount - paid;
                    if (paid > 0 && paid < selectedDebtorForPay.amount) {
                      return (
                        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#FFF7ED', borderRadius: 12, padding: 14, marginTop: 16, borderWidth: 1, borderColor: '#FFEDD5' }}>
                          <Ionicons name="information-circle" size={22} color="#F97316" style={{ marginRight: 10 }} />
                          <Text style={{ fontSize: 15, color: '#C2410C', fontWeight: '600', flex: 1 }}>
                            Qolgan qarz: {remaining.toLocaleString()} so'm
                          </Text>
                        </View>
                      );
                    }
                    if (paid >= selectedDebtorForPay.amount && paid > 0) {
                      return (
                        <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#F0FDF4', borderRadius: 12, padding: 14, marginTop: 16, borderWidth: 1, borderColor: '#DCFCE7' }}>
                          <Ionicons name="checkmark-circle" size={22} color="#22C55E" style={{ marginRight: 10 }} />
                          <Text style={{ fontSize: 15, color: '#15803D', fontWeight: '600', flex: 1 }}>
                            Ajoyib! Qarz to'liq uziladi.
                          </Text>
                        </View>
                      );
                    }
                    return null;
                  })()}

                  <View style={{ flexDirection: 'row', gap: 12, marginTop: 32 }}>
                    <TouchableOpacity 
                      style={{ flex: 1, height: 56, backgroundColor: '#F1F5F9', borderRadius: 16, justifyContent: 'center', alignItems: 'center' }} 
                      onPress={() => setShowPayDebtModal(false)}
                    >
                      <Text style={{ color: '#475569', fontSize: 16, fontWeight: '700' }}>Bekor qilish</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={{ flex: 1.5, height: 56, backgroundColor: (!payAmount || parseInt(payAmount.replace(/\D/g, ''), 10) <= 0) ? '#CBD5E1' : '#28A745', borderRadius: 16, justifyContent: 'center', alignItems: 'center', flexDirection: 'row', gap: 8 }}
                      onPress={handlePartialPayDebt}
                      disabled={!payAmount || parseInt(payAmount.replace(/\D/g, ''), 10) <= 0}
                    >
                      <Ionicons name="checkmark-done-circle" size={22} color="#fff" />
                      <Text style={{ color: '#fff', fontSize: 16, fontWeight: '700' }}>Tasdiqlash</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}
            </View>
          </View>
        </Modal>

        <View style={[styles.statsGrid, { marginBottom: 20 }]}>
          <View style={[styles.statCard, { flex: 1, backgroundColor: '#FFF5F5', borderColor: '#FFEBEB', borderWidth: 1 }]}>
            <View style={styles.statIconWrapperRed}>
              <Ionicons name="wallet-outline" size={24} color="#E31E24" />
            </View>
            <View>
              <Text style={styles.statLabel}>Umumiy Qarz Miqdori</Text>
              <Text style={[styles.statValue, { color: '#E31E24' }]}>
                {debtors.reduce((sum, d) => sum + d.amount, 0).toLocaleString()} so'm
              </Text>
            </View>
          </View>
          <View style={[styles.statCard, { flex: 1 }]}>
             <View style={styles.statIconWrapperGray}>
              <Ionicons name="people-outline" size={24} color="#333" />
            </View>
            <View>
              <Text style={styles.statLabel}>Qarzdorlar Soni</Text>
              <Text style={styles.statValue}>{debtors.length} ta</Text>
            </View>
          </View>
          <View style={[styles.statCard, { flex: 1 }]}>
             <View style={styles.statIconWrapperGreen}>
              <Ionicons name="checkmark-circle-outline" size={24} color="#28A745" />
            </View>
            <View>
              <Text style={styles.statLabel}>To'langan QarZlar (Oy)</Text>
              <Text style={styles.statValue}>{totalPaidAmount.toLocaleString()} so'm</Text>
            </View>
          </View>
        </View>

        {showFilterOptions && (
          <View style={styles.filterContainer}>
            <TouchableOpacity
              style={[styles.filterBtn, debtFilter === 'all' && styles.filterBtnActive]}
              onPress={() => setDebtFilter('all')}
            >
              <Text style={[styles.filterBtnText, debtFilter === 'all' && styles.filterBtnTextActive]}>
                Barchasi ({debtors.length})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterBtn,
                styles.filterBtnRed,
                debtFilter === 'overdue' && styles.filterBtnRedActive
              ]}
              onPress={() => setDebtFilter('overdue')}
            >
              <View style={[styles.dotIndicator, { backgroundColor: '#E31E24' }]} />
              <Text style={[
                styles.filterBtnText,
                styles.filterBtnRedText,
                debtFilter === 'overdue' && styles.filterBtnRedTextActive
              ]}>
                Muddati o'tganlar ({overdueCount})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterBtn,
                styles.filterBtnOrange,
                debtFilter === 'approaching' && styles.filterBtnOrangeActive
              ]}
              onPress={() => setDebtFilter('approaching')}
            >
              <View style={[styles.dotIndicator, { backgroundColor: '#FB8C00' }]} />
              <Text style={[
                styles.filterBtnText,
                styles.filterBtnOrangeText,
                debtFilter === 'approaching' && styles.filterBtnOrangeTextActive
              ]}>
                Muddati yaqinlashayotganlar ({approachingCount})
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.filterBtn,
                styles.filterBtnGreen,
                debtFilter === 'future' && styles.filterBtnGreenActive
              ]}
              onPress={() => setDebtFilter('future')}
            >
              <View style={[styles.dotIndicator, { backgroundColor: '#28A745' }]} />
              <Text style={[
                styles.filterBtnText,
                styles.filterBtnGreenText,
                debtFilter === 'future' && styles.filterBtnGreenTextActive
              ]}>
                To'lashga ancha borlar ({farCount})
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.tableHeader}>
          <Text style={[styles.th, { flex: 2.5 }]}>FIO</Text>
          <Text style={[styles.th, { flex: 1.5 }]}>Telefon</Text>
          <Text style={[styles.th, { flex: 2 }]}>Qarz Summasi</Text>
          <Text style={[styles.th, { flex: 1.5, textAlign: 'center' }]}>Muddati</Text>
          <Text style={[styles.th, { flex: 1, textAlign: 'right' }]}>Amal</Text>
        </View>
        {filteredDebtors.map(debtor => {
          let isOver = debtor.over;
          try {
            const [day, month, year] = debtor.date.split('.').map(Number);
            const deadlineDate = new Date(year, month - 1, day);
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            isOver = deadlineDate < today;
          } catch (e) {}

          return (
            <View key={debtor.id} style={styles.tr}>
              <View style={{ flex: 2.5, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <View style={styles.miniAvatar}>
                  <Text style={styles.miniAvatarText}>{(debtor.name || '?').charAt(0).toUpperCase()}</Text>
                </View>
                <Text style={{ fontWeight: '600', color: '#333' }}>{debtor.name}</Text>
              </View>
              <Text style={[styles.td, { flex: 1.5, color: '#666' }]}>{debtor.phone}</Text>
              <Text style={[styles.td, { flex: 2, fontWeight: 'bold', color: '#E31E24' }]}>
                {debtor.amount.toLocaleString()} so'm
              </Text>
              <View style={{ flex: 1.5, flexDirection: 'row', justifyContent: 'center' }}>
                 <View style={[styles.badge, isOver ? {backgroundColor: '#FFEBEE'} : styles.badgeWarning]}>
                    <Text style={[styles.badgeText, isOver ? {color: '#C62828'} : styles.badgeWarningText]}>
                      {debtor.date}
                    </Text>
                 </View>
              </View>
              <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'flex-end' }}>
                <TouchableOpacity
                  style={styles.payDebtBtn}
                  onPress={() => openPayDebtModal(debtor)}
                >
                  <Ionicons name="checkmark-circle-outline" size={14} color="#fff" />
                  <Text style={styles.payDebtBtnText}>To'lash</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
      </View>
    );
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'Hisobotlar': return renderOverview();
      case 'Sales': return renderSales();
      case 'Staff': return renderStaff();
      case 'Inventory': return renderInventory();
      case 'Expenses': return renderExpenses();
      case 'Qarzdorlar': return renderDebtors();
      case 'Settings':
        return (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Tizim sozlamalari</Text>
            <View style={styles.settingItem}>
               <Text style={styles.settingLabel}>Profil rasmi</Text>
               <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
                 <Image source={{ uri: adminAvatar }} style={{ width: 64, height: 64, borderRadius: 32 }} />
                 <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: '#F0F0F0' }]} onPress={handlePickAvatar}>
                   <Ionicons name="camera-outline" size={20} color="#333" />
                   <Text style={[styles.primaryBtnText, { color: '#333' }]}>Rasm yuklash</Text>
                 </TouchableOpacity>
               </View>
            </View>
            <View style={styles.settingItem}>
               <View>
                 <Text style={styles.settingLabel}>Admin ismi</Text>
                 <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                   <TextInput 
                     style={[styles.settingInput, { flex: 1, marginBottom: 0, backgroundColor: isEditingProfile ? '#fff' : '#F8F9FA' }]} 
                     value={adminName} 
                     editable={isEditingProfile}
                     onChangeText={(val) => {
                       setAdminName(val);
                       if (Platform.OS === 'web') localStorage.setItem('adminName', val);
                     }}
                   />
                   <TouchableOpacity 
                     style={{ padding: 12, backgroundColor: isEditingProfile ? '#E8F5E9' : '#F0F0F0', borderRadius: 8 }}
                     onPress={() => setIsEditingProfile(!isEditingProfile)}
                   >
                     <Ionicons name={isEditingProfile ? "checkmark" : "pencil-outline"} size={20} color={isEditingProfile ? "#28A745" : "#333"} />
                   </TouchableOpacity>
                 </View>
               </View>
            </View>
            <View style={styles.settingItem}>
               <View>
                 <Text style={styles.settingLabel}>Do'kon nomi</Text>
                 <TextInput 
                   style={styles.settingInput} 
                   defaultValue={Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage.getItem('shopName') || 'iComp POS' : 'iComp POS'} 
                   onChangeText={(val) => {
                     if (Platform.OS === 'web') localStorage.setItem('shopName', val);
                   }}
                 />
               </View>
            </View>
            <View style={styles.settingItem}>
               <View>
                 <Text style={styles.settingLabel}>Admin paroli</Text>
                 <TextInput 
                   style={styles.settingInput} 
                   defaultValue={Platform.OS === 'web' && typeof localStorage !== 'undefined' ? localStorage.getItem('adminPassword') || '' : ''} 
                   onChangeText={(val) => {
                     if (Platform.OS === 'web') localStorage.setItem('adminPassword', val);
                   }}
                   secureTextEntry
                 />
               </View>
            </View>

            {/* Wi-Fi orqali Printer va Shtrix-kod Aparatini Aniqlash */}
            <View style={{ height: 1, backgroundColor: '#eee', marginVertical: 20 }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
              <View>
                <Text style={styles.cardTitle}>Wi-Fi Qurilmalar (Chek va Shtrix-kod Aparati)</Text>
                <Text style={{ fontSize: 13, color: '#64748B', marginTop: 2 }}>
                  Bir xil Wi-Fi tarmoqqa ulangan chek printer va etiketka aparatini avtomatik aniqlang
                </Text>
              </View>
              <TouchableOpacity
                style={[styles.primaryBtn, isScanningWifi && { opacity: 0.7 }]}
                onPress={handleScanWifiDevices}
                disabled={isScanningWifi}
              >
                <Ionicons name="wifi-outline" size={18} color="#fff" />
                <Text style={styles.primaryBtnText}>
                  {isScanningWifi ? 'Qidirilmoqda...' : 'Wi-Fi orqali aniqlash'}
                </Text>
              </TouchableOpacity>
            </View>

            {wifiScanStatus ? (
              <View style={{ backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', borderRadius: 12, padding: 12, marginBottom: 14 }}>
                <Text style={{ fontSize: 13, color: '#1E40AF', fontWeight: '500' }}>{wifiScanStatus}</Text>
              </View>
            ) : null}

            {discoveredDevices.length > 0 && (
              <View style={{ backgroundColor: '#F8FAFC', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 14, marginBottom: 18, gap: 10 }}>
                <Text style={{ fontSize: 13, fontWeight: '700', color: '#334155' }}>Aniqlangan qurilmalar:</Text>
                {discoveredDevices.map((dev) => (
                  <View
                    key={dev.id}
                    style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', padding: 12, borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', flexWrap: 'wrap', gap: 10 }}
                  >
                    <View style={{ flex: 1, minWidth: 180 }}>
                      <Text style={{ fontWeight: '700', color: '#0F172A', fontSize: 14 }}>{dev.name}</Text>
                      <Text style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>
                        {dev.ip ? `IP: ${dev.ip}:${dev.port || 9100}` : `Port: ${dev.portName || 'Tizim'}`} • {dev.source}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <TouchableOpacity
                        style={{ backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 }}
                        onPress={() => {
                          const mode = dev.ip ? 'wifi' : 'system';
                          setReceiptMode(mode);
                          if (dev.ip) {
                            setReceiptPrinterIp(dev.ip);
                            setReceiptPrinterPort(String(dev.port || 9100));
                          }
                          savePrinterConfig({
                            receiptMode: mode,
                            receiptPrinterName: dev.name,
                            receiptPrinterIp: dev.ip || '',
                            receiptPrinterPort: dev.port || 9100,
                          });
                          setSuccessMessage(`Chek printer sifatida tanlandi: ${dev.name}`);
                          setShowSuccessModal(true);
                        }}
                      >
                        <Text style={{ color: '#2563EB', fontSize: 12, fontWeight: '700' }}>Chek printer qilish</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={{ backgroundColor: '#FAF5FF', borderWidth: 1, borderColor: '#E9D5FF', paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8 }}
                        onPress={() => {
                          const mode = dev.ip ? 'wifi' : 'system';
                          setBarcodeMode(mode);
                          if (dev.ip) {
                            setBarcodePrinterIp(dev.ip);
                            setBarcodePrinterPort(String(dev.port || 9100));
                          }
                          savePrinterConfig({
                            barcodeMode: mode,
                            barcodePrinterName: dev.name,
                            barcodePrinterIp: dev.ip || '',
                            barcodePrinterPort: dev.port || 9100,
                          });
                          setSuccessMessage(`Shtrix-kod aparati sifatida tanlandi: ${dev.name}`);
                          setShowSuccessModal(true);
                        }}
                      >
                        <Text style={{ color: '#9333EA', fontSize: 12, fontWeight: '700' }}>Shtrix-kod aparati</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* 1. Chek Uradigan Aparat (Receipt Printer) */}
            <View style={{ backgroundColor: '#F8FAFC', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 16 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 10 }}>
                1. Chek uradigan aparat (Termoprinter)
              </Text>

              <Text style={styles.settingLabel}>Ulanish turi</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                {([
                  { id: 'system', label: 'Tizim / Brauzer (Wi-Fi / USB)' },
                  { id: 'wifi', label: 'To‘g‘ridan-to‘g‘ri Wi-Fi IP (:9100)' },
                ] as const).map((m) => (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.catChip, receiptMode === m.id && styles.catChipActive, { flex: 1, alignItems: 'center', paddingVertical: 10 }]}
                    onPress={() => {
                      setReceiptMode(m.id);
                      savePrinterConfig({ receiptMode: m.id });
                    }}
                  >
                    <Text style={[styles.catChipText, receiptMode === m.id && styles.catChipTextActive]}>{m.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {receiptMode === 'wifi' && (
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                  <View style={{ flex: 2 }}>
                    <Text style={styles.settingLabel}>Wi-Fi Printer IP manzili</Text>
                    <TextInput
                      style={styles.settingInput}
                      placeholder="192.168.1.100"
                      value={receiptPrinterIp}
                      onChangeText={(val) => {
                        setReceiptPrinterIp(val);
                        savePrinterConfig({ receiptPrinterIp: val });
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.settingLabel}>Port</Text>
                    <TextInput
                      style={styles.settingInput}
                      placeholder="9100"
                      keyboardType="numeric"
                      value={receiptPrinterPort}
                      onChangeText={(val) => {
                        setReceiptPrinterPort(val);
                        savePrinterConfig({ receiptPrinterPort: parseInt(val, 10) || 9100 });
                      }}
                    />
                  </View>
                  <View style={{ justifyContent: 'flex-end' }}>
                    <TouchableOpacity
                      style={{ height: 48, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE', justifyContent: 'center' }}
                      onPress={async () => {
                        const res = await testWifiPrinterIp(receiptPrinterIp, parseInt(receiptPrinterPort, 10) || 9100);
                        if (!res.bridgeOnline) {
                          setWifiScanStatus("IP ni tekshirish uchun lokal bridge (`npm run backend`) yoqilgan bo'lishi kerak.");
                        } else if (res.reachable) {
                          setSuccessMessage(`Chek printer (${receiptPrinterIp}) Wi-Fi orqali ulandi!`);
                          setShowSuccessModal(true);
                        } else {
                          setWifiScanStatus(`Chek printer (${receiptPrinterIp}:${receiptPrinterPort}) javob bermadi.`);
                        }
                      }}
                    >
                      <Text style={{ color: '#2563EB', fontWeight: '700', fontSize: 13 }}>Tekshirish</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              <Text style={styles.settingLabel}>Chek qog'ozi o'lchami</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                {(['58mm', '80mm'] as const).map((w) => (
                  <TouchableOpacity
                    key={w}
                    style={[
                      styles.catChip,
                      paperWidth === w && styles.catChipActive,
                      { flex: 1, alignItems: 'center', paddingVertical: 10 },
                    ]}
                    onPress={() => {
                      setPaperWidth(w);
                      savePrinterConfig({ paperWidth: w });
                    }}
                  >
                    <Text style={[styles.catChipText, paperWidth === w && styles.catChipTextActive]}>
                      {w} (Termoprinter)
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.settingLabel}>Sotuvdan keyin avtomatik chek chiqarish</Text>
              <TouchableOpacity
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  backgroundColor: autoPrint ? '#EFF6FF' : '#fff',
                  borderWidth: 1,
                  borderColor: autoPrint ? '#2563EB' : '#E2E8F0',
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 12,
                }}
                onPress={() => {
                  const next = !autoPrint;
                  setAutoPrint(next);
                  savePrinterConfig({ autoPrint: next });
                }}
              >
                <Text style={{ fontSize: 14, fontWeight: '600', color: autoPrint ? '#2563EB' : '#555' }}>
                  {autoPrint ? 'Yoqilgan (Avtomatik chiqaradi)' : "O'chirilgan (Tugma bosilganda chiqaradi)"}
                </Text>
                <Ionicons
                  name={autoPrint ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={autoPrint ? '#2563EB' : '#999'}
                />
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.saveSettingsBtn, { backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#2563EB', marginTop: 4, flexDirection: 'row', justifyContent: 'center', gap: 8 }]}
                onPress={() => {
                  savePrinterConfig({
                    paperWidth,
                    autoPrint,
                    shopPhone: receiptPhone,
                    footerText: receiptFooter,
                    receiptMode,
                    receiptPrinterIp,
                    receiptPrinterPort: parseInt(receiptPrinterPort, 10) || 9100,
                  });
                  printReceipt({
                    id: 'TEST-' + Date.now(),
                    items: [
                      { name: 'Asus TUF Gaming F15', quantity: 1, price: 10800000 },
                      { name: 'Logitech G102 Sichqoncha', quantity: 2, price: 320000 },
                    ],
                    total: 11440000,
                    method: 'Naqd',
                  });
                }}
              >
                <Ionicons name="print-outline" size={20} color="#2563EB" />
                <Text style={[styles.saveSettingsText, { color: '#2563EB' }]}>Sinov chekini chiqarish</Text>
              </TouchableOpacity>
            </View>

            {/* 2. Shtrix-kod / Etiketka Aparati */}
            <View style={{ backgroundColor: '#F8FAFC', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#E2E8F0', marginBottom: 16 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: '#0F172A', marginBottom: 10 }}>
                2. Shtrix-kod aparati (Etiketka printer va Skaner)
              </Text>

              <Text style={styles.settingLabel}>Ulanish turi</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                {([
                  { id: 'system', label: 'Tizim / Brauzer (Wi-Fi / USB)' },
                  { id: 'wifi', label: 'To‘g‘ridan-to‘g‘ri Wi-Fi IP (:9100)' },
                ] as const).map((m) => (
                  <TouchableOpacity
                    key={m.id}
                    style={[styles.catChip, barcodeMode === m.id && styles.catChipActive, { flex: 1, alignItems: 'center', paddingVertical: 10 }]}
                    onPress={() => {
                      setBarcodeMode(m.id);
                      savePrinterConfig({ barcodeMode: m.id });
                    }}
                  >
                    <Text style={[styles.catChipText, barcodeMode === m.id && styles.catChipTextActive]}>{m.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {barcodeMode === 'wifi' && (
                <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                  <View style={{ flex: 2 }}>
                    <Text style={styles.settingLabel}>Wi-Fi Etiketka Printer IP</Text>
                    <TextInput
                      style={styles.settingInput}
                      placeholder="192.168.1.101"
                      value={barcodePrinterIp}
                      onChangeText={(val) => {
                        setBarcodePrinterIp(val);
                        savePrinterConfig({ barcodePrinterIp: val });
                      }}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.settingLabel}>Port</Text>
                    <TextInput
                      style={styles.settingInput}
                      placeholder="9100"
                      keyboardType="numeric"
                      value={barcodePrinterPort}
                      onChangeText={(val) => {
                        setBarcodePrinterPort(val);
                        savePrinterConfig({ barcodePrinterPort: parseInt(val, 10) || 9100 });
                      }}
                    />
                  </View>
                  <View style={{ justifyContent: 'flex-end' }}>
                    <TouchableOpacity
                      style={{ height: 48, paddingHorizontal: 14, borderRadius: 12, backgroundColor: '#FAF5FF', borderWidth: 1, borderColor: '#E9D5FF', justifyContent: 'center' }}
                      onPress={async () => {
                        const res = await testWifiPrinterIp(barcodePrinterIp, parseInt(barcodePrinterPort, 10) || 9100);
                        if (!res.bridgeOnline) {
                          setWifiScanStatus("IP ni tekshirish uchun lokal bridge (`npm run backend`) yoqilgan bo'lishi kerak.");
                        } else if (res.reachable) {
                          setSuccessMessage(`Shtrix-kod aparati (${barcodePrinterIp}) Wi-Fi orqali ulandi!`);
                          setShowSuccessModal(true);
                        } else {
                          setWifiScanStatus(`Shtrix-kod aparati (${barcodePrinterIp}:${barcodePrinterPort}) javob bermadi.`);
                        }
                      }}
                    >
                      <Text style={{ color: '#9333EA', fontWeight: '700', fontSize: 13 }}>Tekshirish</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              <Text style={styles.settingLabel}>Nakleyka (Etiketka) o'lchami</Text>
              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
                {(['58x40mm', '40x30mm'] as const).map((sz) => (
                  <TouchableOpacity
                    key={sz}
                    style={[styles.catChip, barcodeLabelSize === sz && styles.catChipActive, { flex: 1, alignItems: 'center', paddingVertical: 10 }]}
                    onPress={() => {
                      setBarcodeLabelSize(sz);
                      savePrinterConfig({ barcodeLabelSize: sz });
                    }}
                  >
                    <Text style={[styles.catChipText, barcodeLabelSize === sz && styles.catChipTextActive]}>{sz}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[styles.saveSettingsBtn, { backgroundColor: '#FAF5FF', borderWidth: 1, borderColor: '#D8B4FE', marginTop: 4, flexDirection: 'row', justifyContent: 'center', gap: 8 }]}
                onPress={() => {
                  savePrinterConfig({
                    barcodeMode,
                    barcodePrinterIp,
                    barcodePrinterPort: parseInt(barcodePrinterPort, 10) || 9100,
                    barcodeLabelSize,
                  });
                  printBarcodeLabel({
                    name: 'Kingston Fury 16GB',
                    price: 520000,
                    code: '200123456789',
                  });
                }}
              >
                <Ionicons name="barcode-outline" size={20} color="#9333EA" />
                <Text style={[styles.saveSettingsText, { color: '#9333EA' }]}>Sinov shtrix-kod chiqarish</Text>
              </TouchableOpacity>

              <View style={[styles.settingItem, { marginTop: 14, marginBottom: 0 }]}>
                <Text style={styles.settingLabel}>Shtrix-kod skanerini tekshirish (shu yerga bosing va skanerlang)</Text>
                <TextInput
                  style={styles.settingInput}
                  placeholder="Skaner bilan shtrix-kodni o'qing..."
                  value={scannerTestValue}
                  onChangeText={setScannerTestValue}
                />
              </View>
            </View>

            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>Chekdagi telefon raqami</Text>
              <TextInput
                style={styles.settingInput}
                placeholder="+998 90 123 45 67"
                value={receiptPhone}
                onChangeText={(val) => {
                  setReceiptPhone(val);
                  savePrinterConfig({ shopPhone: val });
                }}
              />
            </View>

            <View style={styles.settingItem}>
              <Text style={styles.settingLabel}>Chek pastidagi matn</Text>
              <TextInput
                style={styles.settingInput}
                placeholder="Xaridingiz uchun rahmat!"
                value={receiptFooter}
                onChangeText={(val) => {
                  setReceiptFooter(val);
                  savePrinterConfig({ footerText: val });
                }}
              />
            </View>
            <TouchableOpacity 
              style={styles.saveSettingsBtn} 
              onPress={() => {
                setSuccessMessage('Barcha sozlamalar muvaffaqiyatli saqlandi!');
                setShowSuccessModal(true);
              }}
            >
               <Text style={styles.saveSettingsText}>Saqlash</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.saveSettingsBtn, { backgroundColor: '#fff', borderWidth: 1, borderColor: '#E31E24', marginTop: 16 }]} 
              onPress={async () => {
                await supabase.auth.signOut();
                if (Platform.OS === 'web') {
                  localStorage.removeItem('isRegistered');
                }
                router.replace('/login');
              }}
            >
               <Text style={[styles.saveSettingsText, { color: '#E31E24' }]}>Tizimdan chiqish</Text>
            </TouchableOpacity>
            <TouchableOpacity 
              style={[styles.saveSettingsBtn, { backgroundColor: '#FFEBEE', borderWidth: 1, borderColor: '#E31E24', marginTop: 16 }]} 
              onPress={() => {
                if (Platform.OS === 'web') {
                  localStorage.clear();
                }
                router.replace('/login');
              }}
            >
               <Text style={[styles.saveSettingsText, { color: '#E31E24' }]}>Profilni o'chirish</Text>
            </TouchableOpacity>
          </View>
        );
      default: return renderOverview();
    }
  };

  const renderSuccessModal = () => (
    <Modal
      visible={showSuccessModal}
      transparent
      animationType="fade"
      onRequestClose={() => setShowSuccessModal(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={[styles.modalBox, { alignItems: 'center', paddingVertical: 40 }]}>
          <View style={{ width: 80, height: 80, borderRadius: 40, backgroundColor: '#E8F5E9', justifyContent: 'center', alignItems: 'center', marginBottom: 20 }}>
            <Ionicons name="checkmark-circle" size={48} color="#28A745" />
          </View>
          <Text style={[styles.modalTitle, { textAlign: 'center', marginBottom: 10 }]}>Muvaffaqiyatli!</Text>
          <Text style={{ fontSize: 16, color: '#666', textAlign: 'center', marginBottom: 30, paddingHorizontal: 20 }}>
            {successMessage}
          </Text>
          <TouchableOpacity 
            style={[styles.saveBtn, { width: '80%', flex: 0 }]} 
            onPress={() => setShowSuccessModal(false)}
          >
            <Text style={styles.saveBtnText}>Tushunarli</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );

  const renderSidebar = () => (
    <View style={styles.sidebar}>
      <View style={styles.logoContainer}>
        <View style={styles.logoBadge}>
          <Text style={styles.logoText}>iC</Text>
        </View>
        <Text style={styles.logoTitle}>iComp</Text>
      </View>

      <View style={styles.navContainer}>
        <SidebarItem 
          icon="bar-chart-outline" 
          label="Hisobotlar" 
          active={activeTab === 'Hisobotlar'} 
          onPress={() => setActiveTab('Hisobotlar')} 
        />
        <SidebarItem 
          icon="cart-outline" 
          label="Savdolar" 
          active={activeTab === 'Sales'} 
          onPress={() => router.push('/admin/sales')} 
        />
        <SidebarItem 
          icon="people-outline" 
          label="Xodimlar" 
          active={activeTab === 'Staff'} 
          onPress={() => setActiveTab('Staff')} 
        />
        <SidebarItem 
          icon="book-outline" 
          label="Qarzdorlar" 
          active={activeTab === 'Qarzdorlar'} 
          onPress={() => setActiveTab('Qarzdorlar')} 
        />
        <SidebarItem 
          icon="cube-outline" 
          label="Ombor qoldig'i" 
          active={activeTab === 'Inventory'} 
          onPress={() => setActiveTab('Inventory')} 
        />
        <View style={styles.navDivider} />

        <SidebarItem 
          icon="wallet-outline" 
          label="Xarajatlar" 
          active={activeTab === 'Expenses'} 
          onPress={() => setActiveTab('Expenses')} 
        />
        <SidebarItem 
          icon="settings-outline" 
          label="Sozlamalar" 
          active={activeTab === 'Settings'} 
          onPress={() => setActiveTab('Settings')} 
        />
      </View>

      <View style={styles.sidebarFooter}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.replace('/(tabs)')}>
          <Ionicons name="arrow-back-outline" size={24} color="#333" />
          <Text style={styles.backText}>Qaytish</Text>
        </TouchableOpacity>
        <TouchableOpacity 
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 16, marginHorizontal: 14, marginBottom: 10, borderRadius: 12, backgroundColor: '#FAF5FF', borderWidth: 1, borderColor: '#E9D5FF' }}
          onPress={() => router.push('/super-admin')}
        >
          <Ionicons name="shield-checkmark" size={20} color="#9333EA" />
          <Text style={{ fontSize: 13, fontWeight: '700', color: '#9333EA' }}>Super Admin</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.logoutBtn} onPress={async () => {
          await supabase.auth.signOut();
          router.replace('/login');
        }}>
          <Ionicons name="log-out-outline" size={24} color="#E31E24" />
          <Text style={styles.logoutText}>Chiqish</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      
      {IS_DESKTOP && renderSidebar()}

      <View style={styles.mainContent}>
        {/* Header */}
        <View style={[styles.header, { paddingTop: Platform.OS === 'web' ? 20 : insets.top + 10 }]}>
          <View>
            <Text style={styles.greeting}>
              {activeTab === 'Hisobotlar' ? 'Hisobotlar va Statistika' : 
               activeTab === 'Sales' ? 'Savdo tarixi' :
               activeTab === 'Staff' ? 'Xodimlar' :
               activeTab === 'Inventory' ? 'Ombor' :
               activeTab === 'Qarzdorlar' ? 'Qarzdorlar' :
               activeTab === 'Expenses' ? 'Xarajatlar' : 'Sozlamalar'}
            </Text>
            <Text style={styles.subGreeting}>Xush kelibsiz! Tizim holati bilan tanishing</Text>
          </View>
          

        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {renderContent()}
        </ScrollView>
        {renderSuccessModal()}
      </View>
      {Platform.OS === 'web' && (
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' } as any}
        />
      )}
    </View>
  );
}

function SidebarItem({ icon, label, active = false, onPress = () => {} }: any) {
  return (
    <TouchableOpacity 
      style={[styles.sidebarItem, active && styles.sidebarItemActive]} 
      onPress={onPress}
    >
      <Ionicons name={icon} size={22} color={active ? '#fff' : '#666'} />
      <Text style={[styles.sidebarItemLabel, active && styles.sidebarItemLabelActive]}>{label}</Text>
    </TouchableOpacity>
  );
}

function QuickAction({ icon, label, color, onPress }: any) {
  return (
    <TouchableOpacity style={styles.quickActionCard} onPress={onPress}>
      <View style={[styles.quickActionIcon, { backgroundColor: color + '10' }]}>
        <Ionicons name={icon} size={24} color={color} />
      </View>
      <Text style={styles.quickActionLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8F9FA',
    flexDirection: 'row',
  },
  sidebar: {
    width: 240,
    backgroundColor: '#fff',
    borderRightWidth: 1,
    borderRightColor: '#eee',
    paddingVertical: 20,
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    marginBottom: 30,
    gap: 12,
  },
  logoBadge: {
    width: 36,
    height: 36,
    backgroundColor: '#2563EB',
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  logoTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#2563EB',
    letterSpacing: 1,
  },
  navContainer: {
    paddingHorizontal: 12,
    gap: 4,
  },
  sidebarItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
  },
  sidebarItemActive: {
    backgroundColor: '#2563EB',
  },
  sidebarItemLabel: {
    fontSize: 15,
    color: '#666',
    marginLeft: 12,
    fontWeight: '500',
  },
  sidebarItemLabelActive: {
    color: '#fff',
    fontWeight: '600',
  },
  navDivider: {
    height: 1,
    backgroundColor: '#eee',
    marginVertical: 12,
    marginHorizontal: 10,
  },
  sidebarFooter: {
    marginTop: 'auto',
    gap: 16,
    paddingBottom: 20,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  backText: {
    color: '#333',
    fontWeight: '600',
    fontSize: 15,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 28,
    gap: 12,
  },
  logoutText: {
    color: '#333',
    fontWeight: '600',
    fontSize: 15,
  },
  mainContent: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 30,
    paddingBottom: 20,
  },
  greeting: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#1A1A1A',
  },
  subGreeting: {
    fontSize: 15,
    color: '#666',
    marginTop: 4,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    height: 52,
    borderRadius: 12,
    width: 300,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  searchInput: {
    flex: 1,
    marginLeft: 12,
    fontSize: 15,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  iconBtn: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#fff',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
    position: 'relative',
  },
  notifBadge: {
    position: 'absolute',
    top: 15,
    right: 15,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#E31E24',
    borderWidth: 2,
    borderColor: '#fff',
  },
  profileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    padding: 6,
    paddingHorizontal: 12,
    borderRadius: 12,
    gap: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 10,
  },
  profileText: {
    fontWeight: '600',
    color: '#333',
    fontSize: 15,
  },
  scrollContent: {
    padding: 30,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 20,
    marginBottom: 30,
  },
  statCard: {
    flex: 1,
    minWidth: 220,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  statIconContainer: {
    width: 60,
    height: 60,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statIconWrapperRed: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#FFEBEE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statIconWrapperGray: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#F5F5F5',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statIconWrapperGreen: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#E8F5E9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  statInfo: {
    flex: 1,
  },
  statLabelText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '500',
  },
  statValueText: {
    fontSize: 22,
    fontWeight: 'bold',
    marginVertical: 4,
  },
  trendContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  trendText: {
    fontSize: 12,
    color: '#28A745',
    fontWeight: '600',
    marginLeft: 4,
  },
  contentRow: {
    flexDirection: 'row',
    gap: 20,
    marginBottom: 30,
    flexWrap: 'wrap',
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  chartCard: {
    flex: 2,
    minWidth: 400,
  },
  activityCard: {
    flex: 1,
    minWidth: 320,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1A1A1A',
  },
  cardAction: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  cardActionText: {
    fontSize: 13,
    color: '#2563EB',
    fontWeight: '600',
    marginRight: 4,
  },
  cardLink: {
    fontSize: 13,
    color: '#2563EB',
    fontWeight: '600',
  },
  chartPlaceholder: {
    height: 220,
    justifyContent: 'flex-end',
  },
  chartBars: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 180,
    paddingHorizontal: 10,
  },
  chartBarGroup: {
    alignItems: 'center',
    width: '10%',
    height: '100%',
    justifyContent: 'flex-end',
  },
  chartBar: {
    width: 12,
    borderRadius: 6,
  },
  chartDay: {
    fontSize: 12,
    color: '#999',
    marginTop: 10,
    fontWeight: '500',
  },
  transactionList: {
    gap: 16,
  },
  transactionItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  transactionAvatar: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: '#F8F9FA',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  transactionAvatarText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#666',
  },
  transactionInfo: {
    flex: 1,
  },
  transactionName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1A1A1A',
  },
  transactionTime: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  transactionPrice: {
    alignItems: 'flex-end',
  },
  transactionAmount: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1A1A1A',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    marginTop: 4,
  },
  statusText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  quickActions: {
    marginBottom: 40,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1A1A1A',
    marginBottom: 20,
  },
  actionGrid: {
    flexDirection: 'row',
    gap: 20,
    flexWrap: 'wrap',
  },
  quickActionCard: {
    backgroundColor: '#fff',
    padding: 24,
    borderRadius: 20,
    alignItems: 'center',
    flex: 1,
    minWidth: 160,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  quickActionIcon: {
    width: 52,
    height: 52,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  quickActionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    textAlign: 'center',
  },
  // Table styles
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    backgroundColor: '#FAFAFA',
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
  },
  th: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#999',
    textTransform: 'uppercase',
  },
  tr: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  td: {
    fontSize: 15,
    color: '#333',
  },
  tdTextBold: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1A1A1A',
  },
  actionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#FFEBEE',
  },
  actionBtnText: {
    color: '#E31E24',
    fontWeight: 'bold',
    fontSize: 13,
  },
  miniAvatar: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#F0F0F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  miniAvatarText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#666',
  },
  tableImage: {
    width: 40,
    height: 40,
    borderRadius: 8,
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  badgeSuccess: { backgroundColor: '#E8F5E9' },
  badgeWarning: { backgroundColor: '#FFF3E0' },
  badgeInfo: { backgroundColor: '#E3F2FD' },
  badgeSuccessText: { color: '#2E7D32', fontSize: 12, fontWeight: 'bold' },
  badgeWarningText: { color: '#EF6C00', fontSize: 12, fontWeight: 'bold' },
  badgeInfoText: { color: '#2196F3', fontSize: 12, fontWeight: 'bold' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 8,
  },
  primaryBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  searchBarSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 10,
    width: 250,
  },
  searchInputSmall: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  emptyState: {
    padding: 100,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.5,
  },
  emptyStateText: {
    marginTop: 20,
    fontSize: 18,
    color: '#666',
    fontWeight: '500',
  },
  settingItem: {
    marginBottom: 20,
    marginTop: 10,
  },
  settingLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  settingInput: {
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    borderWidth: 1,
    borderColor: '#eee',
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  saveSettingsBtn: {
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
  },
  saveSettingsText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  // Analytics Styles
  analyticsHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  periodPicker: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    padding: 4,
    borderRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
    elevation: 2,
  },
  periodBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  periodBtnActive: {
    backgroundColor: '#2563EB',
  },
  periodBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
  },
  periodBtnTextActive: {
    color: '#fff',
  },
  exportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#28A745',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 8,
  },
  exportBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },
  analyticsStatCard: {
    flex: 1,
    minWidth: 250,
    backgroundColor: '#fff',
    borderRadius: 20,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  analyticsStatLabel: {
    fontSize: 15,
    color: '#666',
    fontWeight: '500',
  },
  analyticsStatValue: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#1A1A1A',
    marginVertical: 8,
  },
  analyticsTrend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  analyticsTrendText: {
    fontSize: 13,
    color: '#28A745',
    fontWeight: '600',
  },
  analyticsChartContainer: {
    height: 250,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingTop: 20,
  },
  analyticsChartBarGroup: {
    alignItems: 'center',
    width: '7%',
  },
  analyticsChartBar: {
    width: '100%',
    backgroundColor: '#2563EB',
    borderRadius: 6,
    opacity: 0.8,
  },
  analyticsChartLabel: {
    fontSize: 10,
    color: '#999',
    marginTop: 8,
    fontWeight: '600',
  },
  paymentMethodsContainer: {
    gap: 20,
    paddingTop: 10,
  },
  paymentMethodItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  paymentMethodIconBox: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: '#E8F5E9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  paymentMethodName: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1A1A1A',
    marginBottom: 4,
  },
  progressBarBg: {
    height: 8,
    backgroundColor: '#F0F0F0',
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 4,
  },
  paymentMethodPercent: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1A1A1A',
    width: 45,
    textAlign: 'right',
  },
  datePicker: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 8,
  },
  dateText: {
    fontSize: 13,
    color: '#333',
    fontWeight: '600',
  },
  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalBox: {
    width: Platform.OS === 'web' ? 450 : '100%',
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.1,
    shadowRadius: 20,
    elevation: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#1A1A1A',
  },
  modalInput: {
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    padding: 16,
    fontSize: 16,
    color: '#1A1A1A',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#eee',
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  fieldLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 8,
  },
  categoryPicker: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  catChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F8F9FA',
    borderWidth: 1,
    borderColor: '#eee',
  },
  catChipActive: {
    backgroundColor: '#2563EB',
    borderColor: '#2563EB',
  },
  catChipText: {
    fontSize: 14,
    color: '#666',
    fontWeight: '600',
  },
  catChipTextActive: {
    color: '#fff',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
  },
  cancelBtnText: {
    color: '#666',
    fontWeight: 'bold',
    fontSize: 16,
  },
  saveBtn: {
    flex: 2,
    flexDirection: 'row',
    backgroundColor: '#2563EB',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveBtnDisabled: {
    backgroundColor: '#FFEBEE',
  },
  saveBtnText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 16,
  },
  headerActionsSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  primaryBtnSmall: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    gap: 6,
  },
  primaryBtnTextSmall: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 13,
  },
  filterToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderWidth: 1.5,
    borderColor: '#E31E24',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
    gap: 8,
  },
  filterToggleBtnActive: {
    backgroundColor: '#E31E24',
  },
  filterToggleText: {
    color: '#E31E24',
    fontWeight: 'bold',
    fontSize: 15,
  },
  filterContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    backgroundColor: '#F8F9FA',
    padding: 12,
    borderRadius: 12,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: '#eee',
  },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ddd',
    gap: 6,
  },
  filterBtnActive: {
    backgroundColor: '#333',
    borderColor: '#333',
  },
  filterBtnText: {
    fontSize: 13,
    color: '#555',
    fontWeight: '600',
  },
  filterBtnTextActive: {
    color: '#fff',
  },
  dotIndicator: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  filterBtnRed: {
    borderColor: '#FFCDD2',
  },
  filterBtnRedActive: {
    backgroundColor: '#E31E24',
    borderColor: '#E31E24',
  },
  filterBtnRedText: {
    color: '#C62828',
  },
  filterBtnRedTextActive: {
    color: '#fff',
  },
  filterBtnOrange: {
    borderColor: '#FFE0B2',
  },
  filterBtnOrangeActive: {
    backgroundColor: '#FB8C00',
    borderColor: '#FB8C00',
  },
  filterBtnOrangeText: {
    color: '#EF6C00',
  },
  filterBtnOrangeTextActive: {
    color: '#fff',
  },
  filterBtnGreen: {
    borderColor: '#C8E6C9',
  },
  filterBtnGreenActive: {
    backgroundColor: '#28A745',
    borderColor: '#28A745',
  },
  filterBtnGreenText: {
    color: '#2E7D32',
  },
  filterBtnGreenTextActive: {
    color: '#fff',
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statLabel: {
    fontSize: 13,
    color: '#666',
    fontWeight: '500',
    marginBottom: 4,
  },
  statValue: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1A1A1A',
  },
  payDebtBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#28A745',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 5,
  },
  payDebtBtnText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
});
