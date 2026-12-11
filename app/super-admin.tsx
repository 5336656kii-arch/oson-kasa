import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../lib/supabase';

interface StoreItem {
  id: string;
  name: string;
  owner_name?: string;
  location: string;
  phone: string;
  pin: string;
  email?: string;
  password?: string;
  status?: 'active' | 'blocked';
  plan?: string;
  monthly_price?: number;
  expires_at?: string;
  daily_revenue: number;
  active_terminals: string;
  notes?: string;
  created_at?: string;
}

interface RegisteredUser {
  id: string;
  email: string;
  shop_name?: string;
  created_at?: string;
}

const generateUUID = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

const DEFAULT_STORES: StoreItem[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: '1-Filial (Asosiy)',
    owner_name: '1-Filial Kassiri',
    location: 'Asosiy do\'kon',
    phone: '+998 90 000 00 01',
    pin: '1111',
    status: 'active',
    plan: 'Asosiy',
    monthly_price: 0,
    expires_at: 'Cheksiz',
    daily_revenue: 0,
    active_terminals: '1 ta kassa',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: '2-Filial',
    owner_name: '2-Filial Kassiri',
    location: '2-do\'kon',
    phone: '+998 90 000 00 02',
    pin: '2222',
    status: 'active',
    plan: 'Asosiy',
    monthly_price: 0,
    expires_at: 'Cheksiz',
    daily_revenue: 0,
    active_terminals: '1 ta kassa',
  },
];

export default function SuperAdminScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isDesktop = width > 900;

  // PIN Lock State (Default: 7777)
  const [adminPin, setAdminPin] = useState('7777');
  const [enteredPin, setEnteredPin] = useState('');
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [pinError, setPinError] = useState('');

  // Tabs & Filters
  const [activeTab, setActiveTab] = useState<'stores' | 'users'>('stores');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'blocked'>('all');

  // Stores & Registered Users
  const [stores, setStores] = useState<StoreItem[]>([]);
  const [registeredUsers, setRegisteredUsers] = useState<RegisteredUser[]>([]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showPinChangeModal, setShowPinChangeModal] = useState(false);
  const [showAdminPinModal, setShowAdminPinModal] = useState(false);

  // Form states
  const [selectedStore, setSelectedStore] = useState<StoreItem | null>(null);
  const [formName, setFormName] = useState('');
  const [formOwner, setFormOwner] = useState('');
  const [formLocation, setFormLocation] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formPin, setFormPin] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formPassword, setFormPassword] = useState('');
  const [formPlan, setFormPlan] = useState('Oylik');
  const [formPrice, setFormPrice] = useState('250000');
  const [formExpires, setFormExpires] = useState('2026-12-31');
  const [formStatus, setFormStatus] = useState<'active' | 'blocked'>('active');

  const [newStorePin, setNewStorePin] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');

  // Toast
  const [toastMsg, setToastMsg] = useState('');

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2500);
  };

  useEffect(() => {
    if (Platform.OS === 'web') {
      const savedAdminPin = localStorage.getItem('oson_kassa_super_admin_pin');
      if (savedAdminPin) setAdminPin(savedAdminPin);

      const savedStores = localStorage.getItem('oson_kassa_super_admin_stores');
      if (savedStores) {
        try {
          setStores(JSON.parse(savedStores));
        } catch {
          setStores(DEFAULT_STORES);
        }
      } else {
        setStores(DEFAULT_STORES);
      }
    } else {
      setStores(DEFAULT_STORES);
    }

    syncFromSupabase();
  }, []);

  const syncFromSupabase = async () => {
    setIsSyncing(true);
    try {
      const { data, error } = await supabase
        .from('stores')
        .select('*')
        .order('created_at', { ascending: true });
      if (!error && data && data.length > 0) {
        // Compute today's revenue per branch from Supabase transactions if available
        let enriched = data;
        try {
          const todayIso = new Date().toISOString().slice(0, 10);
          const { data: trxs } = await supabase
            .from('transactions')
            .select('user_id, amount, created_at');
          if (trxs && trxs.length > 0) {
            enriched = data.map((st: any) => {
              const rev = trxs
                .filter((t: any) => t.user_id === st.id && String(t.created_at || '').startsWith(todayIso))
                .reduce((acc: number, t: any) => acc + (Number(t.amount) || 0), 0);
              return { ...st, daily_revenue: rev || st.daily_revenue || 0 };
            });
          }
        } catch {}

        setStores(enriched);
        if (Platform.OS === 'web') {
          localStorage.setItem('oson_kassa_super_admin_stores', JSON.stringify(enriched));
        }
      }

      const { data: usersData, error: usersErr } = await supabase
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });
      if (!usersErr && usersData) {
        setRegisteredUsers(usersData);
      }
    } catch {
      // Fallback to local
    } finally {
      setIsSyncing(false);
    }
  };

  const saveStoresData = (newStores: StoreItem[]) => {
    setStores(newStores);
    if (Platform.OS === 'web') {
      localStorage.setItem('oson_kassa_super_admin_stores', JSON.stringify(newStores));
    }
  };

  // PIN Unlock
  const handlePinSubmit = () => {
    if (enteredPin.trim() === adminPin) {
      setIsAuthenticated(true);
      setPinError('');
      syncFromSupabase();
    } else {
      setPinError("Noto'g'ri PIN kod! Qayta urinib ko'ring");
    }
  };

  // Copy text
  const handleCopyText = (text: string, label: string, keyId: string) => {
    if (Platform.OS === 'web' && navigator?.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(keyId);
      showToast(`${label} nusxalandi: ${text}`);
      setTimeout(() => setCopiedId(null), 2000);
    } else {
      showToast(`${label}: ${text}`);
    }
  };

  // Change Store PIN
  const handleSaveStorePin = async () => {
    if (!selectedStore || !newStorePin.trim()) return;
    const cleanPin = newStorePin.trim();
    const updated = stores.map((s) => (s.id === selectedStore.id ? { ...s, pin: cleanPin } : s));
    saveStoresData(updated);

    try {
      await supabase.from('stores').update({ pin: cleanPin }).eq('id', selectedStore.id);
    } catch {}

    setShowPinChangeModal(false);
    showToast("Do'kon paroli muvaffaqiyatli o'zgartirildi!");
  };

  // Toggle Block / Active status
  const handleToggleStoreStatus = async (store: StoreItem) => {
    const nextStatus: 'active' | 'blocked' = store.status === 'blocked' ? 'active' : 'blocked';
    const updated = stores.map((s) => (s.id === store.id ? { ...s, status: nextStatus } : s));
    saveStoresData(updated);

    try {
      await supabase.from('stores').update({ status: nextStatus }).eq('id', store.id);
    } catch {}

    showToast(
      nextStatus === 'blocked'
        ? `"${store.name}" vaqtincha bloklandi`
        : `"${store.name}" qayta faollashtirildi`
    );
  };

  const resetForm = () => {
    setFormName('');
    setFormOwner('');
    setFormLocation('');
    setFormPhone('');
    setFormPin(Math.floor(1000 + Math.random() * 9000).toString());
    setFormEmail('');
    setFormPassword('');
    setFormPlan('Oylik');
    setFormPrice('250000');
    setFormExpires('2026-12-31');
    setFormStatus('active');
  };

  // Add New Store
  const handleAddStore = async () => {
    if (!formName.trim() || !formPin.trim()) {
      if (Platform.OS === 'web') {
        window.alert("Iltimos, do'kon nomi va PIN kodni kiriting");
      }
      return;
    }

    const newStore: StoreItem = {
      id: generateUUID(),
      name: formName.trim(),
      owner_name: formOwner.trim() || "Mijoz",
      location: formLocation.trim() || "Toshkent shahri",
      phone: formPhone.trim() || "+998 -- --- -- --",
      pin: formPin.trim(),
      email: formEmail.trim(),
      password: formPassword.trim(),
      status: formStatus,
      plan: formPlan,
      monthly_price: parseInt(formPrice.replace(/\D/g, ''), 10) || 0,
      expires_at: formExpires.trim() || '2026-12-31',
      daily_revenue: 0,
      active_terminals: '1 ta faol',
      created_at: new Date().toISOString(),
    };

    const updated = [...stores, newStore];
    saveStoresData(updated);

    try {
      await supabase.from('stores').insert([newStore]);
    } catch {}

    setShowAddModal(false);
    resetForm();
    showToast("Yangi do'kon muvaffaqiyatli qo'shildi!");
  };

  // Edit Store
  const handleEditStore = async () => {
    if (!selectedStore || !formName.trim()) return;

    const patch: Partial<StoreItem> = {
      name: formName.trim(),
      owner_name: formOwner.trim(),
      location: formLocation.trim(),
      phone: formPhone.trim(),
      pin: formPin.trim(),
      email: formEmail.trim(),
      password: formPassword.trim(),
      plan: formPlan,
      monthly_price: parseInt(formPrice.replace(/\D/g, ''), 10) || 0,
      expires_at: formExpires.trim(),
      status: formStatus,
    };

    const updated = stores.map((s) => (s.id === selectedStore.id ? { ...s, ...patch } : s));
    saveStoresData(updated);

    try {
      await supabase.from('stores').update(patch).eq('id', selectedStore.id);
    } catch {}

    setShowEditModal(false);
    showToast("Do'kon ma'lumotlari yangilandi!");
  };

  // Delete Store
  const handleDeleteStore = async (id: string, name: string) => {
    const confirmDelete =
      Platform.OS === 'web' && typeof window.confirm === 'function'
        ? window.confirm(`Haqiqatan ham "${name}" do'konini o'chirmoqchimisiz?`)
        : true;
    if (confirmDelete) {
      const updated = stores.filter((s) => s.id !== id);
      saveStoresData(updated);
      try {
        await supabase.from('stores').delete().eq('id', id);
      } catch {}
      showToast("Do'kon o'chirildi");
    }
  };

  // Change Super Admin PIN
  const handleSaveAdminPin = () => {
    if (newAdminPin.trim().length >= 4) {
      setAdminPin(newAdminPin.trim());
      if (Platform.OS === 'web') {
        localStorage.setItem('oson_kassa_super_admin_pin', newAdminPin.trim());
      }
      setShowAdminPinModal(false);
      setNewAdminPin('');
      showToast("Super Admin PIN kodi yangilandi!");
    } else if (Platform.OS === 'web') {
      window.alert("PIN kamida 4 ta raqam bo'lishi kerak");
    }
  };

  // Enter Store As Owner/Cashier
  const handleEnterStore = async (store: StoreItem) => {
    if (Platform.OS === 'web') {
      localStorage.setItem('shopName', store.name);
      localStorage.setItem('isRegistered', 'true');
      localStorage.setItem('activeStoreId', store.id);
      localStorage.setItem('activeStorePin', store.pin);
      localStorage.setItem('adminPassword', store.password || store.pin);
    }
    await (supabase.auth as any).signInAsStore(store);
    showToast(`"${store.name}" do'koniga ulanmoqda...`);
    setTimeout(() => {
      router.replace('/(tabs)');
    }, 350);
  };

  const filteredStores = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return stores.filter((s) => {
      const st = s.status || 'active';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        (s.owner_name || '').toLowerCase().includes(q) ||
        (s.location || '').toLowerCase().includes(q) ||
        (s.phone || '').toLowerCase().includes(q) ||
        (s.pin || '').toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q)
      );
    });
  }, [stores, searchQuery, statusFilter]);

  // Totals
  const totalSubscriptionIncome = stores.reduce((sum, s) => sum + (s.monthly_price || 0), 0);
  const activeStoresCount = stores.filter((s) => (s.status || 'active') === 'active').length;
  const blockedStoresCount = stores.filter((s) => s.status === 'blocked').length;

  // Render Lock Screen if not authenticated
  if (!isAuthenticated) {
    return (
      <View style={styles.lockContainer}>
        <View style={styles.lockCard}>
          <View style={styles.lockIconCircle}>
            <Ionicons name="shield-checkmark" size={42} color="#A855F7" />
          </View>
          <Text style={styles.lockTitle}>Super Admin Boshqaruvi</Text>
          <Text style={styles.lockSubtitle}>
            Barcha sotilgan do'konlar, parollar va mijozlarni boshqarish uchun Admin PIN kodni kiriting
          </Text>

          {pinError ? <Text style={styles.errorText}>{pinError}</Text> : null}

          <TextInput
            style={styles.pinInput}
            placeholder="PIN kod (masalan: 7777)"
            placeholderTextColor="#6B7280"
            keyboardType="number-pad"
            secureTextEntry
            maxLength={8}
            value={enteredPin}
            onChangeText={setEnteredPin}
            onSubmitEditing={handlePinSubmit}
            autoFocus
          />

          <TouchableOpacity style={styles.unlockBtn} onPress={handlePinSubmit}>
            <Text style={styles.unlockBtnText}>Boshqaruvga Kirish</Text>
            <Ionicons name="arrow-forward" size={18} color="#FFF" />
          </TouchableOpacity>

          <TouchableOpacity style={styles.backBtn} onPress={() => router.replace('/login')}>
            <Ionicons name="arrow-back" size={16} color="#9CA3AF" />
            <Text style={styles.backBtnText}>Kirish sahifasiga qaytish</Text>
          </TouchableOpacity>

          <Text style={styles.hintText}>* Standart PIN: 7777 (Ichkaridan o'zgartirish mumkin)</Text>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Toast Alert */}
      {toastMsg ? (
        <View style={styles.toast}>
          <Ionicons name="checkmark-circle" size={20} color="#10B981" />
          <Text style={styles.toastText}>{toastMsg}</Text>
        </View>
      ) : null}

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Top Header */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1, minWidth: 280 }}>
            <View style={styles.badgeRow}>
              <View style={styles.superBadge}>
                <Ionicons name="shield-checkmark" size={13} color="#C084FC" />
                <Text style={styles.superBadgeText}>DO'KON EGASI PANELI</Text>
              </View>
              <Text style={styles.superBadgeSub}>iComp filiallari va parollar</Text>
            </View>
            <Text style={styles.mainTitle}>Filiallar va Parollar Boshqaruvi</Text>
            <Text style={styles.mainSubtitle}>
              Har bir filialning kirish kodini (PIN), bugungi kassasini va faolligini nazorat qiling
            </Text>
          </View>

          {/* Right Action Buttons */}
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.syncBtn} onPress={syncFromSupabase} disabled={isSyncing}>
              <Ionicons name="refresh" size={16} color="#C084FC" />
              <Text style={styles.syncBtnText}>{isSyncing ? 'Yangilanmoqda...' : 'Yangilash'}</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.adminPinBadge} onPress={() => setShowAdminPinModal(true)}>
              <Ionicons name="lock-closed" size={15} color="#E9D5FF" />
              <Text style={styles.adminPinBadgeText}>Admin PIN: {adminPin}</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.addStoreBtn}
              onPress={() => {
                resetForm();
                setShowAddModal(true);
              }}
            >
              <Ionicons name="add" size={20} color="#FFF" />
              <Text style={styles.addStoreBtnText}>Yangi Do'kon Qo'shish</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.exitBtn} onPress={() => router.replace('/(tabs)')}>
              <Ionicons name="storefront-outline" size={16} color="#9CA3AF" />
              <Text style={styles.exitBtnText}>Kassaga o'tish</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 4 Stat Cards Row */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <View style={styles.statHeader}>
              <Text style={styles.statLabel}>Jami Bugungi Kassa</Text>
              <View style={[styles.statIconBadge, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                <Ionicons name="trending-up" size={16} color="#10B981" />
              </View>
            </View>
            <Text style={styles.statValue}>
              {stores
                .reduce((sum, s) => {
                  let localRev = 0;
                  if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
                    try {
                      const todayIso = new Date().toISOString().slice(0, 10);
                      const raw = localStorage.getItem(`transactions_${s.id}`);
                      if (raw) {
                        localRev = JSON.parse(raw)
                          .filter((t: any) => String(t.created_at || '').startsWith(todayIso))
                          .reduce((a: number, t: any) => a + (Number(t.amount) || 0), 0);
                      }
                    } catch {}
                  }
                  return sum + (localRev || s.daily_revenue || 0);
                }, 0)
                .toLocaleString('uz-UZ')}{' '}
              so'm
            </Text>
            <Text style={styles.statDesc}>Barcha filiallar bo'yicha bugun</Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statHeader}>
              <Text style={styles.statLabel}>Faol Filiallar</Text>
              <View style={[styles.statIconBadge, { backgroundColor: 'rgba(168, 85, 247, 0.15)' }]}>
                <Ionicons name="checkmark-circle-outline" size={16} color="#A855F7" />
              </View>
            </View>
            <Text style={styles.statValue}>{activeStoresCount} ta faol</Text>
            <Text style={styles.statDesc}>Bloklangan: {blockedStoresCount} ta</Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statHeader}>
              <Text style={styles.statLabel}>Ulangan Filiallar</Text>
              <View style={[styles.statIconBadge, { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}>
                <Ionicons name="business-outline" size={16} color="#3B82F6" />
              </View>
            </View>
            <Text style={styles.statValue}>{stores.length} ta filial</Text>
            <Text style={styles.statDesc}>Har birining alohida PIN kodi bor</Text>
          </View>

          <View style={styles.statCard}>
            <View style={styles.statHeader}>
              <Text style={styles.statLabel}>Admin PIN holati</Text>
              <View style={[styles.statIconBadge, { backgroundColor: 'rgba(6, 182, 212, 0.15)' }]}>
                <Ionicons name="shield-checkmark-outline" size={16} color="#06B6D4" />
              </View>
            </View>
            <Text style={styles.statValue}>Himoyalangan</Text>
            <Text style={styles.statDesc}>Tepadagi "Admin PIN" dan o'zgartiring</Text>
          </View>
        </View>

        {/* Sub-Tabs & Search Bar */}
        <View style={styles.toolbarRow}>
          <View style={styles.tabsGroup}>
            <TouchableOpacity
              style={[styles.tabPill, activeTab === 'stores' && styles.tabPillActive]}
              onPress={() => setActiveTab('stores')}
            >
              <Ionicons name="key-outline" size={15} color={activeTab === 'stores' ? '#FFF' : '#9CA3AF'} />
              <Text style={[styles.tabPillText, activeTab === 'stores' && styles.tabPillTextActive]}>
                Do'konlar va Parollar ({stores.length})
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.tabPill, activeTab === 'users' && styles.tabPillActive]}
              onPress={() => setActiveTab('users')}
            >
              <Ionicons name="globe-outline" size={15} color={activeTab === 'users' ? '#FFF' : '#9CA3AF'} />
              <Text style={[styles.tabPillText, activeTab === 'users' && styles.tabPillTextActive]}>
                Supabase Akkauntlar ({registeredUsers.length})
              </Text>
            </TouchableOpacity>
          </View>

          {activeTab === 'stores' && (
            <View style={styles.filterGroup}>
              <View style={styles.searchBox}>
                <Ionicons name="search" size={16} color="#9CA3AF" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Nomi, egasi, tel yoki PIN..."
                  placeholderTextColor="#6B7280"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                />
              </View>
              {(['all', 'active', 'blocked'] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  style={[styles.filterChip, statusFilter === f && styles.filterChipActive]}
                  onPress={() => setStatusFilter(f)}
                >
                  <Text style={[styles.filterChipText, statusFilter === f && { color: '#FFF' }]}>
                    {f === 'all' ? 'Barchasi' : f === 'active' ? 'Faol' : 'Bloklangan'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {activeTab === 'stores' ? (
          <>
            <View style={styles.sectionHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="key-outline" size={18} color="#C084FC" />
                <Text style={styles.sectionTitle}>Do'konlar va Kirish Parollari (PIN-kodlar)</Text>
              </View>
              <Text style={styles.sectionCount}>Ko'rsatilmoqda: {filteredStores.length} ta do'kon</Text>
            </View>

            <View style={[styles.storesGrid, !isDesktop && styles.storesGridMobile]}>
              {filteredStores.map((store, index) => {
                const isBlocked = store.status === 'blocked';
                return (
                  <View
                    key={store.id}
                    style={[
                      styles.storeCard,
                      isBlocked && { borderColor: 'rgba(239, 68, 68, 0.45)', opacity: 0.85 },
                    ]}
                  >
                    {/* Card Top */}
                    <View style={styles.cardTopRow}>
                      <View style={styles.storeBadge}>
                        <Text style={styles.storeBadgeText}>#{index + 1}</Text>
                      </View>
                      <View style={{ flex: 1, marginLeft: 10 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.storeNameText} numberOfLines={1}>
                            {store.name}
                          </Text>
                          <View
                            style={[
                              styles.statusPill,
                              isBlocked ? styles.statusPillBlocked : styles.statusPillActive,
                            ]}
                          >
                            <Text
                              style={[
                                styles.statusPillText,
                                isBlocked ? { color: '#FCA5A5' } : { color: '#6EE7B7' },
                              ]}
                            >
                              {isBlocked ? 'Bloklangan' : 'Faol'}
                            </Text>
                          </View>
                        </View>
                        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 3 }}>
                          <Ionicons name="location-outline" size={12} color="#9CA3AF" />
                          <Text style={styles.storeLocationText} numberOfLines={1}>
                            {' ' + store.location}
                          </Text>
                        </View>
                      </View>

                      {/* Actions: Block, Edit, Delete */}
                      <View style={styles.cardActions}>
                        <TouchableOpacity
                          style={styles.iconBtn}
                          onPress={() => handleToggleStoreStatus(store)}
                        >
                          <Ionicons
                            name={isBlocked ? 'lock-open-outline' : 'ban-outline'}
                            size={16}
                            color={isBlocked ? '#10B981' : '#F59E0B'}
                          />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.iconBtn}
                          onPress={() => {
                            setSelectedStore(store);
                            setFormName(store.name);
                            setFormOwner(store.owner_name || '');
                            setFormLocation(store.location);
                            setFormPhone(store.phone);
                            setFormPin(store.pin);
                            setFormEmail(store.email || '');
                            setFormPassword(store.password || '');
                            setFormPlan(store.plan || 'Oylik');
                            setFormPrice(String(store.monthly_price || 0));
                            setFormExpires(store.expires_at || '2026-12-31');
                            setFormStatus(store.status || 'active');
                            setShowEditModal(true);
                          }}
                        >
                          <Ionicons name="pencil-outline" size={16} color="#9CA3AF" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.iconBtn}
                          onPress={() => handleDeleteStore(store.id, store.name)}
                        >
                          <Ionicons name="trash-outline" size={16} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </View>

                    {/* Password / PIN Box */}
                    <View style={styles.pinBox}>
                      <View style={styles.pinHeader}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <Ionicons name="key" size={13} color="#C084FC" />
                          <Text style={styles.pinLabel}>KIRISH PAROLI (PIN)</Text>
                        </View>
                        <View style={{ flexDirection: 'row', gap: 12 }}>
                          <TouchableOpacity
                            style={styles.pinActionBtn}
                            onPress={() => handleCopyText(store.pin, 'PIN', `pin-${store.id}`)}
                          >
                            <Ionicons
                              name={copiedId === `pin-${store.id}` ? 'checkmark' : 'copy-outline'}
                              size={13}
                              color={copiedId === `pin-${store.id}` ? '#10B981' : '#A855F7'}
                            />
                            <Text
                              style={[
                                styles.pinActionText,
                                copiedId === `pin-${store.id}` && { color: '#10B981' },
                              ]}
                            >
                              {copiedId === `pin-${store.id}` ? 'Nusxalandi' : 'Nusxa olish'}
                            </Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.pinActionBtn}
                            onPress={() => {
                              setSelectedStore(store);
                              setNewStorePin(store.pin);
                              setShowPinChangeModal(true);
                            }}
                          >
                            <Text style={styles.pinActionText}>Parolni o'zgartirish</Text>
                          </TouchableOpacity>
                        </View>
                      </View>

                      <Text style={styles.pinDisplay}>{store.pin}</Text>
                      <Text style={styles.pinHint}>
                        Ushbu filial xodimi saytga kirishda faqat shu PIN kodni teradi.
                      </Text>

                      {store.email || store.password ? (
                        <View style={styles.credRow}>
                          <Text style={styles.credText} numberOfLines={1}>
                            Login: {store.email || '-'} | Parol: {store.password || '-'}
                          </Text>
                          {store.password ? (
                            <TouchableOpacity
                              onPress={() =>
                                handleCopyText(
                                  `Login: ${store.email || ''}\nParol: ${store.password || ''}\nPIN: ${store.pin}`,
                                  'Kirish ma\'lumotlari',
                                  `cred-${store.id}`
                                )
                              }
                            >
                              <Ionicons name="copy-outline" size={14} color="#C084FC" />
                            </TouchableOpacity>
                          ) : null}
                        </View>
                      ) : null}
                    </View>

                    {/* Details List */}
                    <View style={styles.detailsRow}>
                      <Text style={styles.detailLabel}>Egasi / Mijoz:</Text>
                      <Text style={styles.detailValue}>{store.owner_name || "Ko'rsatilmagan"}</Text>
                    </View>

                    <View style={styles.detailsRow}>
                      <Text style={styles.detailLabel}>Telefon:</Text>
                      <Text style={styles.detailValue}>{store.phone}</Text>
                    </View>

                    <View style={styles.detailsRow}>
                      <Text style={styles.detailLabel}>Tarif / Muddati:</Text>
                      <Text style={[styles.detailValue, { color: '#C084FC', fontWeight: '600' }]}>
                        {store.plan || 'Oylik'} • {store.expires_at || 'Cheksiz'}
                      </Text>
                    </View>

                    <View style={styles.detailsRow}>
                      <Text style={styles.detailLabel}>Bugungi Kassa:</Text>
                      <Text style={[styles.detailValue, { color: '#10B981', fontWeight: '700' }]}>
                        {(() => {
                          let localRev = 0;
                          if (Platform.OS === 'web' && typeof localStorage !== 'undefined') {
                            try {
                              const todayIso = new Date().toISOString().slice(0, 10);
                              const raw = localStorage.getItem(`transactions_${store.id}`);
                              if (raw) {
                                localRev = JSON.parse(raw)
                                  .filter((t: any) => String(t.created_at || '').startsWith(todayIso))
                                  .reduce((a: number, t: any) => a + (Number(t.amount) || 0), 0);
                              }
                            } catch {}
                          }
                          return (localRev || store.daily_revenue || 0).toLocaleString('uz-UZ');
                        })()}{' '}
                        so'm
                      </Text>
                    </View>

                    {/* Enter Store Button */}
                    <TouchableOpacity
                      style={[styles.enterStoreBtn, isBlocked && { opacity: 0.5 }]}
                      onPress={() => handleEnterStore(store)}
                    >
                      <Text style={styles.enterStoreBtnText}>Do'kon Boshqaruviga Kirish</Text>
                      <Ionicons name="arrow-forward" size={16} color="#C084FC" />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
          </>
        ) : (
          <View style={styles.usersCard}>
            <Text style={[styles.sectionTitle, { marginBottom: 14 }]}>
              Supabase orqali ro'yxatdan o'tgan foydalanuvchilar
            </Text>
            {registeredUsers.length === 0 ? (
              <Text style={{ color: '#9CA3AF', paddingVertical: 20 }}>
                Hozircha ro'yxatdan o'tgan foydalanuvchilar topilmadi.
              </Text>
            ) : (
              registeredUsers.map((u) => (
                <View key={u.id} style={styles.userRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#FFF', fontWeight: '700', fontSize: 15 }}>
                      {u.shop_name || "Do'kon nomi yo'q"}
                    </Text>
                    <Text style={{ color: '#9CA3AF', fontSize: 13 }}>{u.email}</Text>
                  </View>
                  <TouchableOpacity
                    style={styles.quickAddUserBtn}
                    onPress={() => {
                      resetForm();
                      setFormName(u.shop_name || u.email.split('@')[0]);
                      setFormEmail(u.email);
                      setShowAddModal(true);
                    }}
                  >
                    <Ionicons name="add-circle-outline" size={16} color="#C084FC" />
                    <Text style={{ color: '#E9D5FF', fontSize: 12, fontWeight: '600' }}>
                      Do'konlar ro'yxatiga qo'shish
                    </Text>
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* MODAL: Yangi Do'kon Qo'shish */}
      <Modal visible={showAddModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScrollWrap}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>+ Yangi Sotilgan Do'kon Qo'shish</Text>
                <TouchableOpacity onPress={() => setShowAddModal(false)}>
                  <Ionicons name="close" size={22} color="#9CA3AF" />
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Do'kon / Filial Nomi *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Masalan: Baraka Market (Chilonzor)"
                placeholderTextColor="#6B7280"
                value={formName}
                onChangeText={setFormName}
              />

              <Text style={styles.inputLabel}>Mijoz (Egasi) Ismi</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Masalan: Sardorbek"
                placeholderTextColor="#6B7280"
                value={formOwner}
                onChangeText={setFormOwner}
              />

              <Text style={styles.inputLabel}>Manzili</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Masalan: Toshkent sh., Chilonzor 9"
                placeholderTextColor="#6B7280"
                value={formLocation}
                onChangeText={setFormLocation}
              />

              <Text style={styles.inputLabel}>Telefon raqami</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="+998 90 123 45 67"
                placeholderTextColor="#6B7280"
                value={formPhone}
                onChangeText={setFormPhone}
              />

              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={styles.inputLabel}>Kirish Paroli (PIN) *</Text>
                <TouchableOpacity
                  onPress={() => setFormPin(Math.floor(1000 + Math.random() * 9000).toString())}
                >
                  <Text style={{ color: '#C084FC', fontSize: 12, marginTop: 10 }}>Tasodifiy PIN yaratish</Text>
                </TouchableOpacity>
              </View>
              <TextInput
                style={styles.modalInput}
                placeholder="Masalan: 4444"
                placeholderTextColor="#6B7280"
                keyboardType="number-pad"
                value={formPin}
                onChangeText={setFormPin}
              />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Email (ixtiyoriy)</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="shop@mail.com"
                    placeholderTextColor="#6B7280"
                    value={formEmail}
                    onChangeText={setFormEmail}
                    autoCapitalize="none"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Admin Parol (ixtiyoriy)</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="Parol"
                    placeholderTextColor="#6B7280"
                    value={formPassword}
                    onChangeText={setFormPassword}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Tarif / Obuna narxi (so'm)</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="250000"
                    placeholderTextColor="#6B7280"
                    keyboardType="number-pad"
                    value={formPrice}
                    onChangeText={setFormPrice}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Tugash sanasi</Text>
                  <TextInput
                    style={styles.modalInput}
                    placeholder="2026-12-31"
                    placeholderTextColor="#6B7280"
                    value={formExpires}
                    onChangeText={setFormExpires}
                  />
                </View>
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowAddModal(false)}>
                  <Text style={styles.modalCancelBtnText}>Bekor qilish</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalSaveBtn} onPress={handleAddStore}>
                  <Text style={styles.modalSaveBtnText}>Saqlash</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* MODAL: Do'konni Tahrirlash */}
      <Modal visible={showEditModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <ScrollView contentContainerStyle={styles.modalScrollWrap}>
            <View style={styles.modalContent}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>Do'konni Tahrirlash</Text>
                <TouchableOpacity onPress={() => setShowEditModal(false)}>
                  <Ionicons name="close" size={22} color="#9CA3AF" />
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Do'kon Nomi</Text>
              <TextInput style={styles.modalInput} value={formName} onChangeText={setFormName} />

              <Text style={styles.inputLabel}>Mijoz (Egasi) Ismi</Text>
              <TextInput style={styles.modalInput} value={formOwner} onChangeText={setFormOwner} />

              <Text style={styles.inputLabel}>Manzili</Text>
              <TextInput style={styles.modalInput} value={formLocation} onChangeText={setFormLocation} />

              <Text style={styles.inputLabel}>Telefon raqami</Text>
              <TextInput style={styles.modalInput} value={formPhone} onChangeText={setFormPhone} />

              <Text style={styles.inputLabel}>Kirish PIN Kodi</Text>
              <TextInput style={styles.modalInput} value={formPin} onChangeText={setFormPin} />

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Email</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={formEmail}
                    onChangeText={setFormEmail}
                    autoCapitalize="none"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Admin Parol</Text>
                  <TextInput style={styles.modalInput} value={formPassword} onChangeText={setFormPassword} />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Tarif narxi (so'm)</Text>
                  <TextInput
                    style={styles.modalInput}
                    keyboardType="number-pad"
                    value={formPrice}
                    onChangeText={setFormPrice}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Tugash sanasi</Text>
                  <TextInput style={styles.modalInput} value={formExpires} onChangeText={setFormExpires} />
                </View>
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowEditModal(false)}>
                  <Text style={styles.modalCancelBtnText}>Bekor qilish</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.modalSaveBtn} onPress={handleEditStore}>
                  <Text style={styles.modalSaveBtnText}>Saqlash</Text>
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* MODAL: Do'kon PIN Kodini O'zgartirish */}
      <Modal visible={showPinChangeModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Parolni O'zgartirish</Text>
              <TouchableOpacity onPress={() => setShowPinChangeModal(false)}>
                <Ionicons name="close" size={22} color="#9CA3AF" />
              </TouchableOpacity>
            </View>

            <Text style={{ color: '#9CA3AF', marginBottom: 15, fontSize: 13 }}>
              Do'kon: <Text style={{ color: '#FFF', fontWeight: 'bold' }}>{selectedStore?.name}</Text>
            </Text>

            <Text style={styles.inputLabel}>Yangi Kirish Paroli (PIN)</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Yangi PIN kiriting"
              placeholderTextColor="#6B7280"
              value={newStorePin}
              onChangeText={setNewStorePin}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowPinChangeModal(false)}>
                <Text style={styles.modalCancelBtnText}>Bekor qilish</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleSaveStorePin}>
                <Text style={styles.modalSaveBtnText}>Yangilash</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MODAL: Super Admin PIN Kodini O'zgartirish */}
      <Modal visible={showAdminPinModal} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Admin PIN Kodni O'zgartirish</Text>
              <TouchableOpacity onPress={() => setShowAdminPinModal(false)}>
                <Ionicons name="close" size={22} color="#9CA3AF" />
              </TouchableOpacity>
            </View>

            <Text style={{ color: '#9CA3AF', marginBottom: 15, fontSize: 13 }}>
              Hozirgi PIN: <Text style={{ color: '#C084FC', fontWeight: 'bold' }}>{adminPin}</Text>
            </Text>

            <Text style={styles.inputLabel}>Yangi 4-xonali PIN kod</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Yangi PIN (masalan: 8888)"
              placeholderTextColor="#6B7280"
              keyboardType="number-pad"
              maxLength={8}
              value={newAdminPin}
              onChangeText={setNewAdminPin}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowAdminPinModal(false)}>
                <Text style={styles.modalCancelBtnText}>Bekor qilish</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.modalSaveBtn} onPress={handleSaveAdminPin}>
                <Text style={styles.modalSaveBtnText}>Saqlash</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0A0814',
  },
  scrollContent: {
    padding: 24,
    paddingBottom: 60,
  },

  // Lock Screen
  lockContainer: {
    flex: 1,
    backgroundColor: '#0A0814',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  lockCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#130F26',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#261F4D',
    padding: 32,
    alignItems: 'center',
  },
  lockIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(168, 85, 247, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.3)',
  },
  lockTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  lockSubtitle: {
    fontSize: 13,
    color: '#9CA3AF',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 18,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 13,
    marginBottom: 12,
  },
  pinInput: {
    width: '100%',
    height: 52,
    backgroundColor: '#1C1638',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#362C68',
    paddingHorizontal: 16,
    color: '#FFF',
    fontSize: 18,
    textAlign: 'center',
    letterSpacing: 4,
    fontWeight: '700',
    marginBottom: 16,
  },
  unlockBtn: {
    width: '100%',
    height: 50,
    backgroundColor: '#7C3AED',
    borderRadius: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  unlockBtnText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 15,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
  },
  backBtnText: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  hintText: {
    color: '#6B7280',
    fontSize: 11,
    marginTop: 20,
    textAlign: 'center',
  },

  // Toast
  toast: {
    position: 'absolute',
    top: 20,
    right: 20,
    zIndex: 9999,
    backgroundColor: '#1E1938',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toastText: {
    color: '#FFF',
    fontWeight: '600',
    fontSize: 14,
  },

  // Main Header
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: 16,
    marginBottom: 24,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
    flexWrap: 'wrap',
  },
  superBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(168, 85, 247, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.4)',
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 10,
  },
  superBadgeText: {
    color: '#C084FC',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  superBadgeSub: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  mainTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 4,
  },
  mainSubtitle: {
    fontSize: 14,
    color: '#9CA3AF',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16132A',
    borderWidth: 1,
    borderColor: '#2E2554',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  syncBtnText: {
    color: '#C084FC',
    fontSize: 13,
    fontWeight: '600',
  },
  adminPinBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#1E1838',
    borderWidth: 1,
    borderColor: '#392C63',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  adminPinBadgeText: {
    color: '#E9D5FF',
    fontSize: 13,
    fontWeight: '600',
  },
  addStoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#8B5CF6',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  addStoreBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  exitBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16132A',
    borderWidth: 1,
    borderColor: '#292248',
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  exitBtnText: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '600',
  },

  // Stat Cards
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    marginBottom: 24,
  },
  statCard: {
    flex: 1,
    minWidth: 200,
    backgroundColor: '#120F24',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#221C42',
    padding: 18,
  },
  statHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  statLabel: {
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '500',
  },
  statIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 4,
  },
  statDesc: {
    fontSize: 11,
    color: '#6B7280',
  },

  // Toolbar
  toolbarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  tabsGroup: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#120F24',
    padding: 4,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#221C42',
  },
  tabPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 8,
  },
  tabPillActive: {
    backgroundColor: '#7C3AED',
  },
  tabPillText: {
    color: '#9CA3AF',
    fontSize: 13,
    fontWeight: '600',
  },
  tabPillTextActive: {
    color: '#FFF',
    fontWeight: '700',
  },
  filterGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#120F24',
    borderWidth: 1,
    borderColor: '#261F4D',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 38,
    minWidth: 220,
  },
  searchInput: {
    flex: 1,
    color: '#FFF',
    fontSize: 13,
  },
  filterChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#120F24',
    borderWidth: 1,
    borderColor: '#261F4D',
  },
  filterChipActive: {
    backgroundColor: '#4C1D95',
    borderColor: '#7C3AED',
  },
  filterChipText: {
    color: '#9CA3AF',
    fontSize: 12,
    fontWeight: '600',
  },

  // Section Header
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
  },
  sectionCount: {
    fontSize: 13,
    color: '#9CA3AF',
  },

  // Grid
  storesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 18,
  },
  storesGridMobile: {
    flexDirection: 'column',
  },
  storeCard: {
    flex: 1,
    minWidth: 320,
    maxWidth: 440,
    backgroundColor: '#130F26',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#241D47',
    padding: 18,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  storeBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: '#2A1F52',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#4A3785',
  },
  storeBadgeText: {
    color: '#C084FC',
    fontWeight: '800',
    fontSize: 14,
  },
  storeNameText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFF',
    flexShrink: 1,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  statusPillActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
  },
  statusPillBlocked: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  storeLocationText: {
    fontSize: 12,
    color: '#9CA3AF',
  },
  cardActions: {
    flexDirection: 'row',
    gap: 6,
  },
  iconBtn: {
    width: 32,
    height: 32,
    borderRadius: 8,
    backgroundColor: '#1A1435',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // PIN Box
  pinBox: {
    backgroundColor: '#0D091C',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#231B45',
    padding: 14,
    marginBottom: 16,
  },
  pinHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  pinLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#C084FC',
    letterSpacing: 0.5,
  },
  pinActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  pinActionText: {
    fontSize: 11,
    color: '#A855F7',
    fontWeight: '600',
  },
  pinDisplay: {
    fontSize: 32,
    fontWeight: '900',
    color: '#FFF',
    letterSpacing: 3,
    marginBottom: 4,
  },
  pinHint: {
    fontSize: 11,
    color: '#6B7280',
    lineHeight: 15,
  },
  credRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#1E173B',
  },
  credText: {
    color: '#D1D5DB',
    fontSize: 12,
    flex: 1,
    marginRight: 8,
  },

  // Details
  detailsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 5,
  },
  detailLabel: {
    fontSize: 13,
    color: '#9CA3AF',
  },
  detailValue: {
    fontSize: 13,
    color: '#D1D5DB',
    fontWeight: '500',
  },

  // Enter Store Button
  enterStoreBtn: {
    marginTop: 16,
    backgroundColor: '#1D163D',
    borderWidth: 1,
    borderColor: '#3B2D6C',
    borderRadius: 10,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  enterStoreBtnText: {
    color: '#E9D5FF',
    fontWeight: '700',
    fontSize: 13,
  },

  // Users tab
  usersCard: {
    backgroundColor: '#130F26',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#241D47',
    padding: 20,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1F183D',
    gap: 12,
    flexWrap: 'wrap',
  },
  quickAddUserBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#231A45',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalScrollWrap: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  modalContent: {
    width: '100%',
    maxWidth: 480,
    minWidth: 320,
    backgroundColor: '#130F26',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#2E2458',
    padding: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFF',
  },
  inputLabel: {
    fontSize: 12,
    color: '#9CA3AF',
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 10,
  },
  modalInput: {
    height: 44,
    backgroundColor: '#1C163A',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#34295F',
    paddingHorizontal: 14,
    color: '#FFF',
    fontSize: 14,
  },
  modalActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 22,
  },
  modalCancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#1C1638',
  },
  modalCancelBtnText: {
    color: '#9CA3AF',
    fontWeight: '600',
    fontSize: 13,
  },
  modalSaveBtn: {
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    backgroundColor: '#8B5CF6',
  },
  modalSaveBtnText: {
    color: '#FFF',
    fontWeight: '700',
    fontSize: 13,
  },
});
