import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Dimensions,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';

const { width } = Dimensions.get('window');
const IS_DESKTOP = width > 768;

const DEFAULT_BRANCHES = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: '1-Filial (Asosiy)',
    pin: '1111',
    status: 'active',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: '2-Filial',
    pin: '2222',
    status: 'active',
  },
];

export default function LoginScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handlePinLogin = async () => {
    const cleanPin = pin.trim();
    if (!cleanPin) {
      setError('Iltimos, kirish kodini (PIN) kiriting');
      return;
    }

    setLoading(true);
    setError('');

    try {
      // 1. Check Super Admin PIN (Do'kon egasi)
      let adminPin = '7777';
      if (Platform.OS === 'web') {
        const savedAdminPin = localStorage.getItem('oson_kassa_super_admin_pin');
        if (savedAdminPin) adminPin = savedAdminPin;
      }

      if (cleanPin === adminPin) {
        setLoading(false);
        router.replace('/super-admin');
        return;
      }

      // 2. Check Stores PIN in Supabase first, then fallback to localStorage / 2 default branches
      let matchedStore: any = null;
      try {
        const { data: sbStores, error: sbErr } = await supabase
          .from('stores')
          .select('*')
          .eq('pin', cleanPin);
        if (!sbErr && sbStores && sbStores.length > 0) {
          matchedStore = sbStores[0];
        }
      } catch {}

      if (!matchedStore) {
        let stores: any[] = DEFAULT_BRANCHES;
        if (Platform.OS === 'web') {
          const saved = localStorage.getItem('oson_kassa_super_admin_stores');
          if (saved) {
            try {
              const parsed = JSON.parse(saved);
              if (Array.isArray(parsed) && parsed.length > 0) {
                stores = parsed;
              }
            } catch {}
          }
        }
        matchedStore = stores.find((s: any) => s.pin === cleanPin);
      }

      if (matchedStore) {
        if (matchedStore.status === 'blocked') {
          setError("Bu filial vaqtincha bloklangan! Do'kon egasi bilan bog'laning.");
          setLoading(false);
          return;
        }

        if (Platform.OS === 'web') {
          localStorage.setItem('shopName', matchedStore.name);
          localStorage.setItem('isRegistered', 'true');
          localStorage.setItem('activeStorePin', cleanPin);
          localStorage.setItem('activeStoreId', matchedStore.id);
          localStorage.setItem('adminPassword', matchedStore.password || cleanPin);
        }

        await supabase.auth.signInAsStore(matchedStore);
        router.replace('/(tabs)');
        return;
      }

      setError("Kirish kodi (PIN) noto'g'ri!");
    } catch (err: any) {
      setError('Kutilmagan xatolik yuz berdi: ' + (err?.message || ''));
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.card}>
        <View style={styles.logoContainer}>
          <View style={styles.logoBadge}>
            <Text style={styles.logoText}>iC</Text>
          </View>
          <Text style={styles.logoTitle}>iComp</Text>
        </View>

        <Text style={styles.title}>Tizimga Kirish</Text>
        <Text style={styles.subtitle}>Filial yoki Super Admin maxfiy kodini kiriting</Text>

        {error ? <Text style={styles.errorText}>{error}</Text> : null}

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Kirish kodi (PIN)</Text>
          <View style={styles.inputWrapper}>
            <Ionicons name="key-outline" size={20} color="#666" style={styles.inputIcon} />
            <TextInput
              style={[styles.input, { fontSize: 20, letterSpacing: 6, fontWeight: '700' }]}
              placeholder="••••"
              placeholderTextColor="#9CA3AF"
              value={pin}
              onChangeText={setPin}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={8}
              onSubmitEditing={handlePinLogin}
              autoFocus
            />
          </View>
        </View>

        <TouchableOpacity
          style={[styles.button, loading && { opacity: 0.7 }]}
          onPress={handlePinLogin}
          disabled={loading}
        >
          <Text style={styles.buttonText}>{loading ? 'Tekshirilmoqda...' : 'Kirish'}</Text>
          {!loading && <Ionicons name="log-in-outline" size={20} color="#fff" />}
        </TouchableOpacity>

        <View
          style={{
            marginTop: 24,
            paddingTop: 18,
            borderTopWidth: 1,
            borderTopColor: '#F3F4F6',
            alignItems: 'center',
          }}
        >
          <TouchableOpacity
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              paddingVertical: 10,
              paddingHorizontal: 16,
              backgroundColor: '#FAF5FF',
              borderRadius: 20,
              borderWidth: 1,
              borderColor: '#E9D5FF',
            }}
            onPress={() => router.push('/super-admin')}
          >
            <Ionicons name="shield-checkmark" size={16} color="#9333EA" />
            <Text style={{ fontSize: 13, fontWeight: '700', color: '#9333EA' }}>
              Super Admin (Do'kon egasi)
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FA',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: IS_DESKTOP ? 430 : '100%',
    backgroundColor: '#fff',
    borderRadius: 24,
    padding: 36,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 10,
  },
  logoContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 28,
  },
  logoBadge: {
    width: 44,
    height: 44,
    backgroundColor: '#2563EB',
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  logoText: {
    color: '#fff',
    fontSize: 22,
    fontWeight: 'bold',
  },
  logoTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#2563EB',
  },
  title: {
    fontSize: 26,
    fontWeight: 'bold',
    color: '#1A1A1A',
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    marginBottom: 26,
  },
  inputGroup: {
    marginBottom: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#333',
    marginBottom: 8,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8F9FA',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#eee',
    paddingHorizontal: 16,
  },
  inputIcon: {
    marginRight: 12,
  },
  input: {
    flex: 1,
    height: 54,
    fontSize: 16,
    color: '#1A1A1A',
    ...Platform.select({ web: { outlineStyle: 'none' } as any, default: {} }),
  },
  button: {
    backgroundColor: '#2563EB',
    flexDirection: 'row',
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    marginTop: 6,
  },
  buttonText: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
  },
  errorText: {
    color: '#E31E24',
    textAlign: 'center',
    marginBottom: 16,
    fontWeight: '600',
  },
});
