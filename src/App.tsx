import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  ArrowLeft,
  Download,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { AdminPanel, AdminTab } from './components/AdminPanel';
import { AIAssistantDrawer, SuggestedOptions } from './components/AIAssistantDrawer';
import { AndroidAppModal } from './components/AndroidAppModal';
import { BookingView } from './components/BookingView';
import { CartDrawer } from './components/CartDrawer';
import { CatalogView } from './components/CatalogView';
import { CustomerAuthBox, CustomerAuthSuccessPayload } from './components/CustomerAuthBox';
import { CustomOrderCalculator } from './components/CustomOrderCalculator';
import { OrderTrackingView } from './components/OrderTrackingView';
import { StoreInfoPoliciesView } from './components/StoreInfoPoliciesView';
import { STUDIO_CONTACTS } from './config/contacts';
import {
  auth,
  authPersistenceReady,
  db,
  getResolvedUserEmail,
  isMasterAdminEmail,
  isMasterAdminFirebaseUser,
  logFirestoreError,
  OperationType,
  signInWithGoogle,
  signOutFirebase,
  testConnection,
} from './firebase';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import { DEFAULT_PRODUCTS, INITIAL_SETTINGS } from './config/defaultSettings';
import {
  AppLang,
  AppNotification,
  AppView,
  Booking,
  BookingStatus,
  BookingType,
  CartItem,
  CurtainProduct,
  CurtainStyle,
  CustomerPrivateProfile,
  FabricType,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentPlan,
  ProductReview,
  StoreSettings,
} from './types';
import { buildGeneralWhatsAppUrl, buildTelUrl, formatINR } from './utils/whatsapp';

const STORAGE_KEYS = {
  products: 'bana_products_v2',
  cart: 'bana_cart_v2',
  settings: 'bana_settings_v4',
  profile: 'bana_profile_v1',
  wishlist: 'bana_wishlist_v1',
  customerSession: 'bana_customer_auth_v1',
  adminSession: 'bana_admin_auth_v1',
};

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mergeProductsWithDefaults(
  list: CurtainProduct[],
  deletedIds: string[] = []
): CurtainProduct[] {
  const deletedSet = new Set(deletedIds);
  return list.filter((p) => p?.id && !deletedSet.has(p.id));
}

function mergeById<T extends { id: string }>(primary: T[], secondary: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of secondary) {
    if (item?.id) map.set(item.id, item);
  }
  for (const item of primary) {
    if (item?.id) map.set(item.id, item);
  }
  return Array.from(map.values()).sort((a, b) => b.id.localeCompare(a.id));
}

function mergeCatalogOverrides(
  baseList: CurtainProduct[],
  serverProducts: CurtainProduct[],
  deletedIds: string[]
): CurtainProduct[] {
  const deletedSet = new Set(deletedIds);
  const map = new Map<string, CurtainProduct>();
  for (const item of baseList) {
    if (item?.id && !deletedSet.has(item.id)) map.set(item.id, item);
  }
  for (const item of serverProducts) {
    if (item?.id && !deletedSet.has(item.id)) map.set(item.id, item);
  }
  return Array.from(map.values());
}

function formatFirestoreWriteErrorHindi(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/permission|insufficient/i.test(msg)) {
    return 'फायरबेस अनुमति त्रुटि (PERMISSION_DENIED): कृपया सुनिश्चित करें कि आप sudhirbana806@gmail.com से लॉगिन हैं।';
  }
  return 'डेटाबेस में सेव करते समय त्रुटि आई। कृपया दोबारा प्रयास करें।';
}

function mergeSettingsWithDefaults(loaded: StoreSettings): StoreSettings {
  const fixedInstallationName =
    loaded.installationContactName === 'प्रहलाद गुज्जर'
      ? STUDIO_CONTACTS.measurementAndFitting.name
      : loaded.installationContactName || STUDIO_CONTACTS.measurementAndFitting.name;
  return {
    ...INITIAL_SETTINGS,
    ...loaded,
    installationContactName: fixedInstallationName,
    email: loaded.email || STUDIO_CONTACTS.masterAdminEmail,
    addonsPricing: {
      liningPerSqFt: {
        ...INITIAL_SETTINGS.addonsPricing.liningPerSqFt,
        ...(loaded.addonsPricing?.liningPerSqFt || {}),
      },
      stylePerPanel: {
        ...INITIAL_SETTINGS.addonsPricing.stylePerPanel,
        ...(loaded.addonsPricing?.stylePerPanel || {}),
      },
      rodFlat: {
        ...INITIAL_SETTINGS.addonsPricing.rodFlat,
        ...(loaded.addonsPricing?.rodFlat || {}),
      },
      pleatsExtraPerPanel: {
        ...INITIAL_SETTINGS.addonsPricing.pleatsExtraPerPanel,
        ...(loaded.addonsPricing?.pleatsExtraPerPanel || {}),
      },
    },
    styleVideos: {
      ...INITIAL_SETTINGS.styleVideos,
      ...(loaded.styleVideos || {}),
    },
  };
}

export default function App() {
  const [lang, setLang] = useState<AppLang>('hi');
  const [adminToken, setAdminToken] = useState<string | null>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.adminSession);
      return saved ? saved.trim() || null : null;
    } catch {
      return null;
    }
  });
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('report');
  const [showAdminLoginGate, setShowAdminLoginGate] = useState(false);
  const [googleAuthBusy, setGoogleAuthBusy] = useState(false);
  const [view, setView] = useState<AppView>('catalog');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [androidModalOpen, setAndroidModalOpen] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const isOnline = useOnlineStatus();

  const [aiOpen, setAiOpen] = useState(false);
  const [aiProduct, setAiProduct] = useState<CurtainProduct | null>(null);
  const [externalSelectedProduct, setExternalSelectedProduct] = useState<CurtainProduct | null>(null);
  const [pendingSuggestedOptions, setPendingSuggestedOptions] =
    useState<SuggestedOptions | null>(null);

  const [products, setProducts] = useState<CurtainProduct[]>(() =>
    mergeProductsWithDefaults(loadFromStorage(STORAGE_KEYS.products, DEFAULT_PRODUCTS))
  );
  const [cart, setCart] = useState<CartItem[]>(() =>
    loadFromStorage(STORAGE_KEYS.cart, [])
  );
  const [orders, setOrders] = useState<Order[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [settings, setSettings] = useState<StoreSettings>(() =>
    mergeSettingsWithDefaults(loadFromStorage(STORAGE_KEYS.settings, INITIAL_SETTINGS))
  );
  const [wishlistIds, setWishlistIds] = useState<string[]>(() =>
    loadFromStorage(STORAGE_KEYS.wishlist, [])
  );
  const [productReviews, setProductReviews] = useState<ProductReview[]>([]);
  const [couponUses, setCouponUses] = useState<Record<string, number>>({});

  // Persisted Customer OTP session (verified with server on startup, cleared cleanly on logout)
  const [customerToken, setCustomerToken] = useState<string | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.customerSession);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as { token?: string };
      return parsed.token || null;
    } catch {
      return null;
    }
  });
  const [customerPhone, setCustomerPhone] = useState<string>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.customerSession);
      if (!raw) return '';
      const parsed = JSON.parse(raw) as { phone?: string };
      return parsed.phone || '';
    } catch {
      return '';
    }
  });

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [localSessionChecked, setLocalSessionChecked] = useState(false);
  const [savedProfile, setSavedProfile] = useState<CustomerPrivateProfile | null>(() =>
    loadFromStorage(STORAGE_KEYS.profile, null)
  );
  const seededFirestoreRef = useRef(false);
  const logoTapRef = useRef<{ count: number; lastAt: number }>({ count: 0, lastAt: 0 });
  const deletedProductIdsRef = useRef<string[]>([]);
  const serverCatalogRef = useRef<{
    products: CurtainProduct[];
    deletedProductIds: string[];
  }>({ products: [], deletedProductIds: [] });
  const firebaseUserEmail = getResolvedUserEmail(firebaseUser);
  const isFirebaseMasterAdmin = isMasterAdminFirebaseUser(firebaseUser);
  const isAdminSessionActive = Boolean(adminToken || isFirebaseMasterAdmin);
  const isCustomerAuthenticated = Boolean(customerToken || firebaseUser);
  const isAnyAuthenticated = Boolean(firebaseUser || customerToken || adminToken);
  const isBootReady = authReady && localSessionChecked;

  const [customPrefill, setCustomPrefill] = useState<{
    fabric: FabricType;
    colorName: string;
    colorHex: string;
    style: CurtainStyle;
    pricePerSqFt?: number;
  } | null>(null);
  const [bookingInitialTab, setBookingInitialTab] = useState<BookingType>('नाप');
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [firestoreConnError, setFirestoreConnError] = useState(false);
  const [firestoreRetryKey, setFirestoreRetryKey] = useState(0);
  const [firestoreRetrying, setFirestoreRetrying] = useState(false);

  useEffect(() => {
    // Scrub legacy anonymous demo PII keys from browser storage
    try {
      localStorage.removeItem('bana_orders_v3');
      localStorage.removeItem('bana_bookings_v3');
      localStorage.removeItem('bana_notifications_v3');
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.products, JSON.stringify(products));
  }, [products]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(cart));
  }, [cart]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  }, [settings]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.wishlist, JSON.stringify(wishlistIds));
  }, [wishlistIds]);
  useEffect(() => {
    if (savedProfile) {
      localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(savedProfile));
    }
  }, [savedProfile]);

  useEffect(() => {
    try {
      if (adminToken) {
        localStorage.setItem(STORAGE_KEYS.adminSession, adminToken);
      } else {
        localStorage.removeItem(STORAGE_KEYS.adminSession);
      }
    } catch {
      // ignore
    }
  }, [adminToken]);

  useEffect(() => {
    try {
      if (customerToken && customerPhone) {
        localStorage.setItem(
          STORAGE_KEYS.customerSession,
          JSON.stringify({ token: customerToken, phone: customerPhone })
        );
      } else {
        localStorage.removeItem(STORAGE_KEYS.customerSession);
      }
    } catch {
      // ignore
    }
  }, [customerToken, customerPhone]);

  // Verify any saved OTP / Admin token on app startup before hiding splash screen
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        if (adminToken) {
          const res = await fetch('/api/admin/status', {
            headers: { Authorization: `Bearer ${adminToken}` },
          });
          if (res.ok) {
            const d = (await res.json()) as { authenticated?: boolean };
            if (!d.authenticated && active) {
              setAdminToken(null);
            }
          }
        }
        if (customerToken) {
          const res = await fetch('/api/customer/orders', {
            headers: { Authorization: `Bearer ${customerToken}` },
          });
          if (res.status === 401 && active) {
            setCustomerToken(null);
            setCustomerPhone('');
          }
        }
      } catch {
        // Offline / transient error: preserve cached token safely
      } finally {
        if (active) setLocalSessionChecked(true);
      }
    })();
    return () => {
      active = false;
    };
    // Run only once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Public non-PII fetch: product reviews, coupon usage counts, & server catalog overrides
  useEffect(() => {
    fetch('/api/reviews')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { reviews?: ProductReview[] } | null) => {
        if (d?.reviews) setProductReviews(d.reviews);
      })
      .catch(() => {});
    fetch('/api/coupons/usage')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { couponUses?: Record<string, number> } | null) => {
        if (d?.couponUses) setCouponUses(d.couponUses);
      })
      .catch(() => {});
    fetch('/api/catalog')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          d: {
            products?: CurtainProduct[];
            deletedProductIds?: string[];
            storeSettings?: StoreSettings | null;
          } | null
        ) => {
          if (!d) return;
          const deletedIds = Array.isArray(d.deletedProductIds) ? d.deletedProductIds : [];
          const serverProds = Array.isArray(d.products) ? d.products : [];
          deletedProductIdsRef.current = deletedIds;
          serverCatalogRef.current = { products: serverProds, deletedProductIds: deletedIds };
          if (serverProds.length > 0 || deletedIds.length > 0) {
            setProducts((prev) =>
              mergeProductsWithDefaults(
                mergeCatalogOverrides(prev, serverProds, deletedIds),
                deletedIds
              )
            );
          }
          if (d.storeSettings) {
            setSettings((prev) =>
              mergeSettingsWithDefaults({ ...prev, ...(d.storeSettings as StoreSettings) })
            );
          }
        }
      )
      .catch(() => {});
  }, []);

  const getCustomerBearerToken = async (): Promise<string | null> => {
    if (customerToken) return customerToken;
    if (firebaseUser) {
      try {
        return await firebaseUser.getIdToken();
      } catch {
        return null;
      }
    }
    return null;
  };

  const getAdminBearerToken = async (): Promise<string | null> => {
    if (adminToken) return adminToken;
    if (firebaseUser && isFirebaseMasterAdmin) {
      try {
        return await firebaseUser.getIdToken();
      } catch {
        return null;
      }
    }
    return null;
  };

  const showToast = (msg: string) => setToast(msg);

  // Firebase Auth listener + persistence wait + Master Admin token sync + User private profile fetch
  useEffect(() => {
    let mounted = true;
    let unsubscribe: (() => void) | null = null;

    void authPersistenceReady.finally(() => {
      if (!mounted) return;
      unsubscribe = onAuthStateChanged(auth, async (user) => {
        if (!mounted) return;
        setFirebaseUser(user);
        setAuthReady(true);

        if (!user) return;

        const adminMatch = isMasterAdminFirebaseUser(user);

        // Sync user document safely (role locked for customers, admin allowed for master email)
        try {
          const userRef = doc(db, 'users', user.uid);
          const snap = await getDoc(userRef);
          if (!snap.exists()) {
            await setDoc(
              userRef,
              stripUndefined({
                uid: user.uid,
                displayName: user.displayName || '',
                role: adminMatch ? 'admin' : 'customer',
                createdAt: new Date().toISOString(),
              })
            );
          } else {
            const existing = snap.data() as { displayName?: string; role?: string };
            if (user.displayName && existing.displayName !== user.displayName) {
              await updateDoc(userRef, { displayName: user.displayName });
            }
          }
        } catch (err) {
          console.error('User doc sync error:', err);
        }

        // Fetch split private profile
        try {
          const privRef = doc(db, 'users', user.uid, 'private', 'info');
          const privSnap = await getDoc(privRef);
          if (privSnap.exists()) {
            setSavedProfile(privSnap.data() as CustomerPrivateProfile);
          }
        } catch (err) {
          console.error('Private profile fetch error:', err);
        }

        // Auto-authenticate Express admin endpoints if Master Admin signed in via Google
        if (adminMatch) {
          try {
            const idToken = await user.getIdToken();
            const res = await fetch('/api/admin/firebase-login', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ idToken }),
            });
            if (res.ok) {
              const data = (await res.json()) as { token?: string };
              if (data.token && mounted) {
                setAdminToken(data.token);
              }
            }
          } catch {
            // Non-fatal: client still has Firebase Admin access via verified Google ID token
          }
        }
      });
    });

    return () => {
      mounted = false;
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const handleRetryFirestoreConnection = async () => {
    setFirestoreRetrying(true);
    try {
      const reachable = await testConnection();
      const [prodSnap, setSnap] = await Promise.all([
        getDocs(collection(db, 'products')),
        getDoc(doc(db, 'settings', 'store')),
      ]);
      if (!prodSnap.empty) {
        const list = prodSnap.docs.map((d) => d.data() as CurtainProduct);
        const { products: srvProds, deletedProductIds: srvDel } = serverCatalogRef.current;
        setProducts(
          mergeProductsWithDefaults(mergeCatalogOverrides(list, srvProds, srvDel), srvDel)
        );
      }
      if (setSnap.exists()) {
        const data = setSnap.data() as StoreSettings;
        setSettings((prev) => mergeSettingsWithDefaults({ ...prev, ...data }));
      }
      if (reachable) {
        setFirestoreConnError(false);
        showToast('डेटाबेस से कनेक्शन फिर से जुड़ गया।');
      } else {
        setFirestoreConnError(true);
      }
      setFirestoreRetryKey((k) => k + 1);
    } catch (err) {
      logFirestoreError(err, OperationType.GET, 'products');
      setFirestoreConnError(true);
    } finally {
      setFirestoreRetrying(false);
    }
  };

  // Firestore Public Subscriptions: Products & Settings
  useEffect(() => {
    let cancelled = false;
    const productsRef = collection(db, 'products');
    const unsubProducts = onSnapshot(
      productsRef,
      (snapshot) => {
        if (cancelled) return;
        setFirestoreConnError(false);
        if (!snapshot.empty) {
          const list = snapshot.docs.map((d) => d.data() as CurtainProduct);
          const { products: srvProds, deletedProductIds: srvDel } = serverCatalogRef.current;
          setProducts(
            mergeProductsWithDefaults(mergeCatalogOverrides(list, srvProds, srvDel), srvDel)
          );
        } else if (isFirebaseMasterAdmin && !seededFirestoreRef.current) {
          seededFirestoreRef.current = true;
          void (async () => {
            try {
              await setDoc(doc(db, 'settings', 'store'), stripUndefined(INITIAL_SETTINGS), {
                merge: true,
              });
            } catch (err) {
              logFirestoreError(err, OperationType.WRITE, 'settings/store');
            }
          })();
        }
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'products');
        void (async () => {
          try {
            const fallbackSnap = await getDocs(productsRef);
            if (!cancelled && !fallbackSnap.empty) {
              const list = fallbackSnap.docs.map((d) => d.data() as CurtainProduct);
              const { products: srvProds, deletedProductIds: srvDel } = serverCatalogRef.current;
              setProducts(
                mergeProductsWithDefaults(mergeCatalogOverrides(list, srvProds, srvDel), srvDel)
              );
              setFirestoreConnError(false);
              return;
            }
          } catch (fallbackErr) {
            logFirestoreError(fallbackErr, OperationType.LIST, 'products');
          }
          if (!cancelled) {
            setFirestoreConnError(true);
          }
        })();
      }
    );

    const storeSettingsRef = doc(db, 'settings', 'store');
    const unsubSettings = onSnapshot(
      storeSettingsRef,
      (snapshot) => {
        if (cancelled) return;
        setFirestoreConnError(false);
        if (snapshot.exists()) {
          const data = snapshot.data() as StoreSettings;
          setSettings((prev) => mergeSettingsWithDefaults({ ...prev, ...data }));
        }
      },
      (error) => {
        logFirestoreError(error, OperationType.GET, 'settings/store');
        void (async () => {
          try {
            const fallbackSnap = await getDoc(storeSettingsRef);
            if (!cancelled && fallbackSnap.exists()) {
              const data = fallbackSnap.data() as StoreSettings;
              setSettings((prev) => mergeSettingsWithDefaults({ ...prev, ...data }));
              setFirestoreConnError(false);
              return;
            }
          } catch (fallbackErr) {
            logFirestoreError(fallbackErr, OperationType.GET, 'settings/store');
          }
          if (!cancelled) {
            setFirestoreConnError(true);
          }
        })();
      }
    );

    return () => {
      cancelled = true;
      unsubProducts();
      unsubSettings();
    };
  }, [isFirebaseMasterAdmin, firestoreRetryKey]);

  // Firestore Authenticated Subscriptions: Orders & Bookings (strictly gated on authReady && firebaseUser)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;
    let cancelled = false;

    const ordersSource = isFirebaseMasterAdmin
      ? collection(db, 'orders')
      : query(collection(db, 'orders'), where('userId', '==', firebaseUser.uid));

    const bookingsSource = isFirebaseMasterAdmin
      ? collection(db, 'bookings')
      : query(collection(db, 'bookings'), where('userId', '==', firebaseUser.uid));

    const unsubOrders = onSnapshot(
      ordersSource,
      (snapshot) => {
        if (cancelled) return;
        setFirestoreConnError(false);
        const list = snapshot.docs.map((d) => d.data() as Order);
        if (list.length > 0 || !isFirebaseMasterAdmin) {
          setOrders((prev) => mergeById(list, prev));
        }
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'orders');
        void (async () => {
          try {
            const fallbackSnap = await getDocs(ordersSource);
            if (!cancelled) {
              const list = fallbackSnap.docs.map((d) => d.data() as Order);
              if (list.length > 0 || !isFirebaseMasterAdmin) {
                setOrders((prev) => mergeById(list, prev));
              }
              return;
            }
          } catch (fallbackErr) {
            logFirestoreError(fallbackErr, OperationType.LIST, 'orders');
          }
          if (!cancelled) {
            setFirestoreConnError(true);
          }
        })();
      }
    );

    const unsubBookings = onSnapshot(
      bookingsSource,
      (snapshot) => {
        if (cancelled) return;
        setFirestoreConnError(false);
        const list = snapshot.docs.map((d) => d.data() as Booking);
        if (list.length > 0 || !isFirebaseMasterAdmin) {
          setBookings((prev) => mergeById(list, prev));
        }
      },
      (error) => {
        logFirestoreError(error, OperationType.LIST, 'bookings');
        void (async () => {
          try {
            const fallbackSnap = await getDocs(bookingsSource);
            if (!cancelled) {
              const list = fallbackSnap.docs.map((d) => d.data() as Booking);
              if (list.length > 0 || !isFirebaseMasterAdmin) {
                setBookings((prev) => mergeById(list, prev));
              }
              return;
            }
          } catch (fallbackErr) {
            logFirestoreError(fallbackErr, OperationType.LIST, 'bookings');
          }
          if (!cancelled) {
            setFirestoreConnError(true);
          }
        })();
      }
    );

    return () => {
      cancelled = true;
      unsubOrders();
      unsubBookings();
    };
  }, [authReady, firebaseUser, isFirebaseMasterAdmin, firestoreRetryKey]);

  // Load authenticated Customer's own server orders/bookings & wishlist
  useEffect(() => {
    if (isAdminSessionActive) return;
    if (!customerToken && !firebaseUser) {
      setOrders([]);
      setBookings([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const bearer = await getCustomerBearerToken();
      if (!bearer || cancelled) return;
      try {
        const res = await fetch('/api/customer/orders', {
          headers: { Authorization: `Bearer ${bearer}` },
        });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as { orders?: Order[]; bookings?: Booking[] };
          if (Array.isArray(data.orders)) setOrders((prev) => mergeById(data.orders!, prev));
          if (Array.isArray(data.bookings)) setBookings((prev) => mergeById(data.bookings!, prev));
        }
      } catch {
        // ignore network hiccup
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [customerToken, firebaseUser, isAdminSessionActive]);

  // Load ALL server orders & bookings exclusively for authenticated Admin
  useEffect(() => {
    if (!isAdminSessionActive) return;
    let cancelled = false;
    void (async () => {
      const bearer = await getAdminBearerToken();
      if (!bearer || cancelled) return;
      try {
        const res = await fetch('/api/admin/orders', {
          headers: { Authorization: `Bearer ${bearer}` },
        });
        if (res.ok && !cancelled) {
          const data = (await res.json()) as {
            orders?: Order[];
            bookings?: Booking[];
            couponUses?: Record<string, number>;
          };
          if (Array.isArray(data.orders)) setOrders((prev) => mergeById(data.orders!, prev));
          if (Array.isArray(data.bookings)) setBookings((prev) => mergeById(data.bookings!, prev));
          if (data.couponUses) setCouponUses(data.couponUses);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAdminSessionActive, adminToken, firebaseUser, isFirebaseMasterAdmin]);

  const handleCustomerAuthenticated = (payload: CustomerAuthSuccessPayload) => {
    setCustomerToken(payload.token);
    setCustomerPhone(payload.phone);
    setShowAdminLoginGate(false);
    setView('catalog');
    if (payload.profile) {
      setSavedProfile((prev) => ({
        ...prev,
        ...payload.profile,
        phone: payload.profile?.phone || payload.phone,
        userId: payload.profile?.userId || `ph:${payload.phone}`,
        updatedAt: new Date().toISOString(),
      }));
    } else {
      setSavedProfile((prev) => ({
        ...prev,
        phone: payload.phone,
        userId: prev?.userId || `ph:${payload.phone}`,
        updatedAt: new Date().toISOString(),
      }));
    }
    if (Array.isArray(payload.wishlist) && payload.wishlist.length > 0) {
      setWishlistIds((prev) => Array.from(new Set([...prev, ...payload.wishlist!])));
    }
    showToast(`मोबाइल नंबर ${payload.phone} से सुरक्षित लॉग-इन सफल हुआ!`);
  };

  const handleUnifiedLogout = async () => {
    try {
      if (auth.currentUser || firebaseUser) {
        await signOutFirebase();
      }
    } catch {
      // ignore
    }
    setAdminToken(null);
    setCustomerToken(null);
    setCustomerPhone('');
    setOrders([]);
    setBookings([]);
    setNotifications([]);
    setSavedProfile(null);
    setMobileMenuOpen(false);
    setCartOpen(false);
    setShowAdminLoginGate(false);
    setView('catalog');
    try {
      localStorage.removeItem(STORAGE_KEYS.profile);
      localStorage.removeItem(STORAGE_KEYS.customerSession);
      localStorage.removeItem(STORAGE_KEYS.adminSession);
    } catch {
      // ignore
    }
    showToast('आपका खाता सुरक्षित रूप से लॉग-आउट हो गया।');
  };

  const handleGoogleSignIn = async () => {
    setGoogleAuthBusy(true);
    try {
      const cred = await signInWithGoogle();
      const user = cred.user;
      const resolvedEmail = getResolvedUserEmail(user);
      setShowAdminLoginGate(false);
      if (isMasterAdminFirebaseUser(user) || isMasterAdminEmail(user.email, user.emailVerified)) {
        const idToken = await user.getIdToken();
        const res = await fetch('/api/admin/firebase-login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken }),
        });
        if (res.ok) {
          const data = (await res.json()) as { token?: string };
          if (data.token) setAdminToken(data.token);
        }
        setView('catalog');
        showToast(
          `मास्टर एडमिन (${resolvedEmail || STUDIO_CONTACTS.masterAdminEmail}) लॉगिन सफल! ऊपर "एडमिन पैनल" बटन खुल गया है।`
        );
      } else {
        setAdminToken(null);
        setView('catalog');
        showToast(
          resolvedEmail
            ? `ग्राहक लॉगिन सफल (${resolvedEmail})`
            : 'Google अकाउंट से ग्राहक लॉगिन सफल हुआ!'
        );
      }
    } catch {
      showToast('Google साइन-इन पूरा नहीं हो सका। कृपया पॉप-अप अनुमति दें।');
    } finally {
      setGoogleAuthBusy(false);
    }
  };

  const handleToggleWishlist = (productId: string) => {
    setWishlistIds((prev) => {
      const exists = prev.includes(productId);
      const next = exists ? prev.filter((id) => id !== productId) : [productId, ...prev];
      showToast(exists ? 'पसंदीदा सूची से हटाया गया।' : 'पसंदीदा सूची (❤️) में सहेजा गया!');
      void (async () => {
        const bearer = await getCustomerBearerToken();
        if (bearer) {
          fetch('/api/customer/wishlist', {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${bearer}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ wishlist: next }),
          }).catch(() => {});
        }
      })();
      return next;
    });
  };

  const handleSaveProfile = (patch: Partial<CustomerPrivateProfile>) => {
    const updatedAt = new Date().toISOString();
    const uid =
      firebaseUser?.uid ||
      (customerPhone ? `ph:${customerPhone}` : savedProfile?.userId || 'local-customer');
    const nextProfile: CustomerPrivateProfile = {
      ...savedProfile,
      ...patch,
      userId: uid,
      updatedAt,
    };
    setSavedProfile(nextProfile);

    void (async () => {
      const bearer = await getCustomerBearerToken();
      if (bearer) {
        fetch('/api/customer/profile', {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${bearer}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(nextProfile),
        }).catch(() => {});
      }
    })();

    if (firebaseUser) {
      const path = `users/${firebaseUser.uid}/private/info`;
      void (async () => {
        try {
          await setDoc(doc(db, 'users', firebaseUser.uid, 'private', 'info'), stripUndefined(nextProfile), {
            merge: true,
          });
        } catch (err) {
          logFirestoreError(err, OperationType.WRITE, path);
        }
      })();
    }
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3800);
    return () => clearTimeout(t);
  }, [toast]);

  const pushNotification = (
    title: string,
    message: string,
    category: 'order' | 'booking' | 'admin',
    referenceId?: string
  ) => {
    const nowLabel = new Date().toLocaleTimeString('hi-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    setNotifications((prev) => [
      {
        id: `notif-${Date.now()}`,
        title,
        message,
        timestamp: `आज, ${nowLabel}`,
        read: false,
        category,
        referenceId,
      },
      ...prev,
    ]);
  };

  const handleAddToCart = (item: Omit<CartItem, 'id'>) => {
    setCart((prev) => {
      if (!item.isCustom) {
        const existing = prev.find(
          (c) =>
            !c.isCustom &&
            c.productId === item.productId &&
            c.sizeLabel === item.sizeLabel
        );
        if (existing) {
          return prev.map((c) =>
            c.id === existing.id ? { ...c, quantity: c.quantity + item.quantity } : c
          );
        }
      }
      return [
        ...prev,
        {
          ...item,
          id: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        },
      ];
    });
    showToast(`"${item.name}" कार्ट में जोड़ा गया।`);
    setCartOpen(true);
  };

  const handleUpdateCartQty = (itemId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.id !== itemId));
      return;
    }
    setCart((prev) => prev.map((c) => (c.id === itemId ? { ...c, quantity: qty } : c)));
  };

  const handleRemoveCartItem = (itemId: string) => {
    setCart((prev) => prev.filter((c) => c.id !== itemId));
  };

  const handlePlaceOrder = async (payload: {
    customerName: string;
    phone: string;
    email: string;
    address: string;
    city?: string;
    pincode: string;
    deliveryZoneId: string;
    deliveryZoneName: string;
    deliveryFee: number;
    paymentMethod: PaymentMethod;
    paymentPlan: PaymentPlan;
    paidNow: number;
    balanceOnDelivery: number;
    couponCode?: string;
    discountAmount: number;
    measurementRequested: boolean;
    preferredVisitDate?: string;
    subtotal: number;
    total: number;
  }): Promise<Order> => {
    const bearer = await getCustomerBearerToken();
    if (!bearer) {
      throw new Error('ऑर्डर पक्का करने के लिए कृपया मोबाइल नंबर + OTP से लॉगिन करें।');
    }

    const nowTime = new Date().toLocaleTimeString('hi-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const draftOrderPayload = stripUndefined({
      ...payload,
      userId: firebaseUser?.uid || (customerPhone ? `ph:${customerPhone}` : undefined),
      createdAt: `आज, ${nowTime}`,
      items: cart,
      status: 'ऑर्डर मिला' as OrderStatus,
      statusHistory: [
        {
          status: 'ऑर्डर मिला' as OrderStatus,
          timestamp: `आज, ${nowTime}`,
          note: `${payload.paymentMethod} (${payload.paymentPlan}) द्वारा ऑर्डर प्राप्त हुआ।`,
        },
      ],
    });

    const res = await fetch('/api/customer/orders', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(draftOrderPayload),
    });

    const data = (await res.json()) as {
      order?: Order;
      autoBooking?: Booking | null;
      couponUses?: Record<string, number>;
      error?: string;
    };

    if (!res.ok || !data.order) {
      throw new Error(data.error || 'ऑर्डर सेव करने में त्रुटि आई। कृपया पुनः प्रयास करें।');
    }

    const savedOrder = data.order;
    const autoBooking = data.autoBooking || null;
    if (data.couponUses) setCouponUses(data.couponUses);

    if (autoBooking) {
      setBookings((prev) => [autoBooking, ...prev]);
    }

    const updatedProductsForAdmin: CurtainProduct[] = [];
    setProducts((prev) =>
      prev.map((prod) => {
        const orderedQty = cart
          .filter((c) => !c.isCustom && c.productId === prod.id)
          .reduce((sum, c) => sum + c.quantity, 0);
        if (orderedQty > 0) {
          const nextProd = {
            ...prod,
            stock: Math.max(0, Math.round(prod.stock - orderedQty)),
          };
          updatedProductsForAdmin.push(nextProd);
          return nextProd;
        }
        return prod;
      })
    );

    setOrders((prev) => [savedOrder, ...prev]);
    setCart([]);

    if (firebaseUser) {
      const { ownerKey: _omitOrderOwnerKey, ...firestoreOrder } = savedOrder as Order & {
        ownerKey?: string;
      };
      void (async () => {
        try {
          await setDoc(
            doc(db, 'orders', savedOrder.id),
            stripUndefined({ ...firestoreOrder, userId: firebaseUser.uid })
          );
        } catch (err) {
          logFirestoreError(err, OperationType.CREATE, `orders/${savedOrder.id}`);
        }
        if (autoBooking) {
          const { ownerKey: _omitBookOwnerKey, ...firestoreAutoBooking } = autoBooking as Booking & {
            ownerKey?: string;
          };
          try {
            await setDoc(
              doc(db, 'bookings', autoBooking.id),
              stripUndefined({ ...firestoreAutoBooking, userId: firebaseUser.uid })
            );
          } catch (err) {
            logFirestoreError(err, OperationType.CREATE, `bookings/${autoBooking.id}`);
          }
        }
        if (isFirebaseMasterAdmin && updatedProductsForAdmin.length > 0) {
          try {
            await Promise.all(
              updatedProductsForAdmin.map((p) =>
                updateDoc(doc(db, 'products', p.id), { stock: p.stock })
              )
            );
          } catch (err) {
            logFirestoreError(err, OperationType.UPDATE, 'products');
          }
        }
      })();
    }

    pushNotification(
      `नया ऑर्डर ${savedOrder.id} कन्फ़र्म`,
      `${payload.customerName} का ${formatINR(payload.total)} का ऑर्डर दर्ज हुआ। रसीद व्हाट्सएप पर भेजने के लिए तैयार है।`,
      'order',
      savedOrder.id
    );
    showToast(`ऑर्डर ${savedOrder.id} पक्का हो गया! रसीद तैयार है।`);
    return savedOrder;
  };

  const handleCreateBooking = async (
    payload: Omit<Booking, 'id' | 'status' | 'createdAt'>
  ): Promise<Booking> => {
    const bearer = await getCustomerBearerToken();
    if (!bearer) {
      throw new Error('बुकिंग सेव करने के लिए कृपया मोबाइल नंबर + OTP से लॉगिन करें।');
    }

    const res = await fetch('/api/customer/bookings', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { booking?: Booking; error?: string };
    if (!res.ok || !data.booking) {
      throw new Error(data.error || 'बुकिंग सेव नहीं हो सकी। कृपया जाँच कर पुनः प्रयास करें।');
    }

    const newBooking = data.booking;
    setBookings((prev) => [newBooking, ...prev]);

    if (firebaseUser) {
      const { ownerKey: _omitBookOwnerKey, ...firestoreBooking } = newBooking as Booking & {
        ownerKey?: string;
      };
      void (async () => {
        try {
          await setDoc(
            doc(db, 'bookings', newBooking.id),
            stripUndefined({ ...firestoreBooking, userId: firebaseUser.uid })
          );
        } catch (err) {
          logFirestoreError(err, OperationType.CREATE, `bookings/${newBooking.id}`);
        }
      })();
    }

    pushNotification(
      `${payload.type} बुकिंग ${newBooking.id} कन्फ़र्म`,
      `${payload.customerName} के लिए ${payload.date} (${payload.timeSlot}) का स्लॉट बुक हुआ।`,
      'booking',
      newBooking.id
    );
    showToast(`बुकिंग ${newBooking.id} कन्फ़र्म हो गई!`);
    return newBooking;
  };

  const handleSubmitProductReview = async (payload: {
    productId: string;
    orderId?: string;
    rating: number;
    comment: string;
    photoUrl?: string;
  }) => {
    const bearer = await getCustomerBearerToken();
    if (!bearer) {
      throw new Error('रेटिंग व फ़ोटो रिव्यू लिखने के लिए कृपया फ़ोन OTP से लॉगिन करें।');
    }
    const res = await fetch('/api/reviews', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${bearer}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { review?: ProductReview; error?: string };
    if (!res.ok || !data.review) {
      throw new Error(data.error || 'रिव्यू सेव करने में त्रुटि आई।');
    }
    setProductReviews((prev) => [data.review!, ...prev]);
    showToast('धन्यवाद! आपका सत्यापित फ़ोटो रिव्यू प्रकाशित हो गया।');
  };

  const handleRecalculateOrderMeasurement = (
    orderId: string,
    measuredW: number,
    measuredH: number
  ) => {
    if (!isAdminSessionActive) {
      showToast('केवल लॉगिन किए हुए एडमिन ही नाप व दाम अपडेट कर सकते हैं।');
      return;
    }
    if (measuredW < 12 || measuredH < 20) return;
    const nowTime = new Date().toLocaleTimeString('hi-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    let updatedOrderRef: Order | null = null;
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const sqFt = Number(((measuredW * measuredH) / 144).toFixed(1));
        const updatedItems = o.items.map((it) => {
          const prod = products.find((p) => p.id === it.productId);
          const rateSqFt = prod?.pricePerSqFt ?? 68;
          const fabricCost = Math.round(sqFt * rateSqFt);
          const stitchingCost = settings.addonsPricing.stylePerPanel[it.style] ?? 200;
          const newUnitPrice = fabricCost + stitchingCost;
          return {
            ...it,
            sizeLabel: `सत्यापित नाप: ${measuredW}" चौ. × ${measuredH}" ऊँ.`,
            unitPrice: newUnitPrice,
          };
        });
        const newSubtotal = updatedItems.reduce(
          (sum, it) => sum + it.unitPrice * it.quantity,
          0
        );
        const newTotal = Math.max(0, newSubtotal - o.discountAmount + o.deliveryFee);
        updatedOrderRef = {
          ...o,
          items: updatedItems,
          subtotal: newSubtotal,
          total: newTotal,
          status: 'नाप की पुष्टि',
          statusHistory: [
            ...o.statusHistory,
            {
              status: 'नाप की पुष्टि',
              timestamp: `आज, ${nowTime}`,
              note: `असली नाप (${measuredW}"×${measuredH}") के अनुसार नया दाम ${formatINR(newTotal)} अपडेट किया गया।`,
            },
          ],
        };
        return updatedOrderRef;
      })
    );

    if (isFirebaseMasterAdmin && updatedOrderRef) {
      const orderToSave = updatedOrderRef;
      void (async () => {
        try {
          await setDoc(doc(db, 'orders', orderId), stripUndefined(orderToSave), { merge: true });
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
        }
      })();
    }

    pushNotification(
      `ऑर्डर ${orderId}: असली नाप अपडेट`,
      `घर पर नाप (${measuredW}"×${measuredH}") के बाद ऑर्डर का नया दाम अपडेट हो गया है।`,
      'order',
      orderId
    );
    showToast(`ऑर्डर ${orderId} का दाम असली नाप से अपडेट हो गया।`);
  };

  const handleUpdateOrderStatus = (orderId: string, status: OrderStatus) => {
    if (!isAdminSessionActive) {
      showToast('केवल लॉगिन किए हुए एडमिन ही ऑर्डर स्थिति बदल सकते हैं।');
      return;
    }
    const nowTime = new Date().toLocaleTimeString('hi-IN', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const noteMap: Record<OrderStatus, string> = {
      'ऑर्डर मिला': 'ऑर्डर प्राप्त और सत्यापित।',
      'नाप की पुष्टि': 'खिड़की/दरवाज़े का असली नाप कन्फ़र्म हो गया है।',
      'सिलाई शुरू': 'आपका पर्दा सिलाई विभाग में कटिंग व स्टिचिंग के लिए गया है।',
      'सिलाई पूरी': 'पर्दे की सिलाई और स्टीम प्रेस पूरी हो गई है।',
      'डिलीवरी के लिए निकला': 'कूरियर/टीम डिलीवरी के लिए निकल चुकी है।',
      'डिलीवर हुआ': 'पर्दा ग्राहक को सफलतापूर्वक प्राप्त हुआ।',
      'इंस्टॉलेशन पूरा': 'घर पर फ़िटिंग और इंस्टॉलेशन सफलतापूर्वक पूरा हुआ।',
    };

    let nextOrderRef: Order | null = null;
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        nextOrderRef = {
          ...o,
          status,
          statusHistory: [
            ...o.statusHistory,
            { status, timestamp: `आज, ${nowTime}`, note: noteMap[status] },
          ],
        };
        return nextOrderRef;
      })
    );

    if (isAdminSessionActive && nextOrderRef) {
      void (async () => {
        const bearer =
          adminToken ||
          (firebaseUser && isFirebaseMasterAdmin ? await firebaseUser.getIdToken() : null);
        if (bearer) {
          fetch(`/api/admin/orders/${encodeURIComponent(orderId)}/status`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${bearer}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ status, note: noteMap[status] }),
          }).catch(() => {});
        }
      })();
    }

    if (isFirebaseMasterAdmin && nextOrderRef) {
      const nextHistory = (nextOrderRef as Order).statusHistory;
      void (async () => {
        try {
          await updateDoc(doc(db, 'orders', orderId), {
            status,
            statusHistory: stripUndefined(nextHistory),
          });
        } catch (err) {
          logFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
        }
      })();
    }

    pushNotification(`ऑर्डर ${orderId}: ${status}`, noteMap[status], 'order', orderId);
    showToast(`ऑर्डर ${orderId} की स्थिति "${status}" कर दी गई।`);
  };

  const isEn = lang === 'en';
  const totalBagCount = cart.reduce((sum, c) => sum + c.quantity, 0);
  const unreadNotifCount = notifications.filter((n) => !n.read).length;
  const purchasedProductIds = Array.from(
    new Set(orders.flatMap((o) => o.items.map((it) => it.productId)))
  );

  const navLinks: Array<{ id: AppView; label: string }> = [
    { id: 'catalog', label: isEn ? 'Catalog' : 'कैटलॉग' },
    { id: 'custom', label: isEn ? 'Custom Size' : 'कस्टम साइज़' },
    { id: 'booking', label: isEn ? 'Measure & Fit' : 'नाप व फ़िटिंग' },
    {
      id: 'tracking',
      label: unreadNotifCount > 0
        ? isEn
          ? `My Orders (${unreadNotifCount})`
          : `मेरे ऑर्डर (${unreadNotifCount})`
        : isEn
        ? 'My Orders'
        : 'मेरे ऑर्डर',
    },
    { id: 'info', label: isEn ? 'Contact & Policy' : 'संपर्क व नीतियाँ' },
  ];

  const navigateTo = (target: AppView) => {
    setView(target);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogoClick = () => {
    const now = Date.now();
    if (now - logoTapRef.current.lastAt <= 2500) {
      logoTapRef.current.count += 1;
    } else {
      logoTapRef.current.count = 1;
    }
    logoTapRef.current.lastAt = now;

    if (logoTapRef.current.count >= 5) {
      logoTapRef.current = { count: 0, lastAt: 0 };
      setAdminInitialTab('report');
      navigateTo('admin');
      showToast('एडमिन लॉगिन बॉक्स खुला।');
      return;
    }
    navigateTo('catalog');
  };

  // Step 3: Startup Loading Screen while Firebase Auth & session state are checked
  if (!isBootReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#FAF9F7] text-[#18181B] px-6 text-center">
        <div className="bg-white border border-[#E5E3DD] rounded-2xl px-8 py-9 max-w-sm w-full space-y-4 shadow-sm">
          <div>
            <p className="text-xl font-semibold tracking-tight text-[#18181B] font-display">
              बाना डिज़ाइनिंग स्टूडियो
            </p>
            <p className="text-xs font-medium text-[#115E59] mt-1">
              {STUDIO_CONTACTS.tagline}
            </p>
          </div>
          <div className="flex items-center justify-center py-2">
            <Loader2 className="w-7 h-7 text-[#115E59] animate-spin" />
          </div>
          <p className="text-xs text-[#52525B]">
            लॉगिन स्थिति की जाँच हो रही है... कृपया प्रतीक्षा करें।
          </p>
        </div>
      </div>
    );
  }

  // Step 1: Dedicated Login Page ONLY when no customer/admin session is active
  if (!isAnyAuthenticated) {
    if (showAdminLoginGate) {
      return (
        <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#18181B]">
          <div className="mx-auto max-w-7xl w-full px-4 pt-5">
            <button
              type="button"
              onClick={() => setShowAdminLoginGate(false)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#115E59] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>लॉगिन पेज पर वापस जाएँ</span>
            </button>
          </div>
          <AdminPanel
            adminToken={adminToken}
            onAdminTokenChange={(tok) => {
              setAdminToken(tok);
              if (tok) {
                setShowAdminLoginGate(false);
                setView('admin');
              }
            }}
            firebaseUser={firebaseUser}
            isFirebaseMasterAdmin={isFirebaseMasterAdmin}
            onGoogleAdminLogin={handleGoogleSignIn}
            onGoogleLogout={handleUnifiedLogout}
            initialTab="report"
            products={products}
            orders={orders}
            bookings={bookings}
            settings={settings}
            onAddProduct={async () => false}
            onUpdateProduct={async () => false}
            onDeleteProduct={async () => false}
            onUpdateOrderStatus={() => {}}
            onRecalculateOrderMeasurement={() => {}}
            onUpdateBookingStatus={() => {}}
            onSaveSettings={async () => false}
            onResetDemoData={async () => false}
          />
          {toast && (
            <div
              role="status"
              className="fixed bottom-5 right-5 z-50 bg-[#18181B] text-white text-xs sm:text-sm px-4 py-3 rounded-xl shadow-lg max-w-sm"
            >
              {toast}
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="min-h-screen flex flex-col justify-center bg-[#FAF9F7] text-[#18181B] px-4 py-10">
        <div className="mx-auto w-full max-w-lg space-y-5">
          <div className="text-center space-y-1.5">
            <p className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#18181B] font-display">
              बाना डिज़ाइनिंग स्टूडियो
            </p>
            <p className="text-xs sm:text-sm font-medium text-[#115E59]">
              BANA Designing Studio · {STUDIO_CONTACTS.tagline}
            </p>
          </div>

          <div className="bg-white border border-[#E5E3DD] rounded-2xl p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="space-y-1">
              <h1 className="text-base sm:text-lg font-semibold text-[#18181B]">
                ऐप में लॉगिन करें (एक बार लॉगिन — हमेशा याद रहेगा)
              </h1>
              <p className="text-xs text-[#52525B] leading-relaxed">
                ग्राहक अपने ऑर्डर और पर्दे देखने के लिए लॉगिन करें। यदि आप मास्टर एडमिन (
                <strong>{STUDIO_CONTACTS.masterAdminEmail}</strong>) हैं, तो लॉगिन करते ही ऊपर{' '}
                <strong>एडमिन पैनल</strong> बटन भी खुल जाएगा।
              </p>
            </div>

            <button
              type="button"
              disabled={googleAuthBusy}
              onClick={() => void handleGoogleSignIn()}
              className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#115E59] hover:bg-[#0F4C47] disabled:opacity-60 rounded-xl transition-colors cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>
                {googleAuthBusy ? 'Google लॉगिन हो रहा है...' : 'Google अकाउंट से 1-क्लिक लॉगिन करें'}
              </span>
            </button>

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-[#E5E3DD]" />
              <span className="shrink mx-3 text-[11px] text-[#71717A]">या मोबाइल OTP से लॉगिन करें</span>
              <div className="flex-grow border-t border-[#E5E3DD]" />
            </div>

            <CustomerAuthBox
              title="मोबाइल नंबर व OTP से ग्राहक लॉगिन"
              subtitle="जिस नंबर से ऑर्डर या नाप बुक करना हो, उस पर 6 अंकों का OTP मँगाएँ।"
              initialPhone={customerPhone}
              onAuthenticated={handleCustomerAuthenticated}
            />

            <div className="pt-2 border-t border-[#F0EEE9] flex items-center justify-between gap-2 text-xs">
              <span className="text-[#71717A]">स्टोर मालिक पासवर्ड लॉगिन:</span>
              <button
                type="button"
                onClick={() => setShowAdminLoginGate(true)}
                className="inline-flex items-center gap-1 font-medium text-[#115E59] hover:underline cursor-pointer"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>एडमिन पासवर्ड से खोलें</span>
              </button>
            </div>
          </div>

          <p className="text-center text-[11px] text-[#71717A]">
            {settings.shopAddress} · {STUDIO_CONTACTS.ordersAndCurtains.name} ({settings.supportPhone})
          </p>
        </div>

        {toast && (
          <div
            role="status"
            className="fixed bottom-5 right-5 z-50 bg-[#18181B] text-white text-xs sm:text-sm px-4 py-3 rounded-xl shadow-lg max-w-sm"
          >
            {toast}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF9F7] text-[#18181B]">
      {/* Top Bar: Brand + Tagline, Nav, Admin/User, Logout, Bag */}
      <header className="sticky top-0 z-40 bg-[#FAF9F7]/95 backdrop-blur-sm border-b border-[#E5E3DD]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 min-h-16 py-2 flex items-center justify-between gap-3 sm:gap-5">
          <button
            type="button"
            onClick={handleLogoClick}
            className="text-left shrink-0 cursor-pointer select-none"
          >
            <span className="block text-base sm:text-lg font-semibold tracking-tight text-[#18181B] font-display leading-tight">
              बाना डिज़ाइनिंग स्टूडियो
            </span>
            <span className="block text-[10px] sm:text-[11px] font-medium text-[#115E59] leading-tight">
              {STUDIO_CONTACTS.tagline}
            </span>
          </button>

          <nav className="hidden md:flex items-center gap-5 text-sm font-medium text-[#52525B]">
            {navLinks.map((link) => {
              const active = view === link.id;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => navigateTo(link.id)}
                  className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[#115E59] text-[#18181B]'
                      : 'border-transparent hover:text-[#18181B] hover:border-[#D6D3CD]'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {isAdminSessionActive && (
              <button
                type="button"
                onClick={() => navigateTo('admin')}
                className={`inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  view === 'admin'
                    ? 'bg-[#92400E] text-white'
                    : 'bg-[#115E59] text-white hover:bg-[#0F4C47]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>एडमिन पैनल</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void handleUnifiedLogout()}
              title={firebaseUserEmail || customerPhone || 'लॉगआउट'}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#DC2626] bg-white border border-[#FECACA] hover:bg-[#FEF2F2] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>लॉगआउट</span>
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#18181B] hover:bg-[#115E59] rounded-lg transition-colors whitespace-nowrap shrink-0 tabular-nums cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>कार्ट ({totalBagCount})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="मेनू"
              className="md:hidden p-2 text-[#18181B] hover:bg-[#F3F2EE] rounded-lg cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden border-t border-[#E5E3DD] bg-white px-4 py-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#FAF9F7] border border-[#E5E3DD] text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#18181B] truncate">
                <UserCheck className="w-3.5 h-3.5 text-[#115E59] shrink-0" />
                <span className="truncate">
                  {firebaseUserEmail || customerPhone || 'सत्यापित लॉगिन'}
                </span>
              </span>
              {isAdminSessionActive && (
                <span className="text-[10px] font-semibold text-[#115E59] shrink-0">एडमिन</span>
              )}
            </div>
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => navigateTo(link.id)}
                className={`block w-full text-left px-3 py-2.5 text-sm font-medium rounded-lg cursor-pointer ${
                  view === link.id
                    ? 'bg-[#115E59]/10 text-[#115E59]'
                    : 'text-[#18181B] hover:bg-[#F3F2EE]'
                }`}
              >
                {link.label}
              </button>
            ))}
            {isAdminSessionActive && (
              <button
                type="button"
                onClick={() => navigateTo('admin')}
                className="flex items-center gap-2 w-full text-left px-3 py-2.5 text-sm font-semibold rounded-lg bg-[#115E59] text-white cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>एडमिन पैनल (मास्टर कंट्रोल)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleUnifiedLogout()}
              className="flex items-center gap-2 w-full text-left px-3 py-2.5 text-sm font-medium rounded-lg text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>लॉगआउट करें</span>
            </button>
          </div>
        )}
      </header>

      {firestoreConnError && (
        <div
          role="alert"
          className="bg-[#FEF2F2] border-b border-[#FECACA] text-[#991B1B] px-4 py-3"
        >
          <div className="mx-auto max-w-7xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-medium">
              <WifiOff className="w-4 h-4 shrink-0 text-[#DC2626]" />
              <span>
                इंटरनेट या डेटाबेस से कनेक्शन नहीं बन पा रहा। कृपया दोबारा कोशिश करें।
              </span>
            </div>
            <button
              type="button"
              onClick={handleRetryFirestoreConnection}
              disabled={firestoreRetrying}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-60 rounded-lg cursor-pointer shrink-0 min-h-[38px]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${firestoreRetrying ? 'animate-spin' : ''}`} />
              <span>{firestoreRetrying ? 'कनेक्ट हो रहा है...' : 'फिर से कोशिश करें'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1">
        {view === 'catalog' && (
          <CatalogView
            lang={lang}
            onToggleLang={setLang}
            products={products}
            settings={settings}
            externalSelectedProduct={externalSelectedProduct}
            pendingSuggestedOptions={pendingSuggestedOptions}
            onClearExternalProduct={() => setExternalSelectedProduct(null)}
            onClearPendingSuggestions={() => setPendingSuggestedOptions(null)}
            onAddToCart={handleAddToCart}
            onNavigateCustom={(prefill) => {
              setCustomPrefill(prefill ?? null);
              navigateTo('custom');
            }}
            onNavigateBooking={(tab) => {
              setBookingInitialTab(tab ?? 'नाप');
              navigateTo('booking');
            }}
            onOpenAI={(prod) => {
              setAiProduct(prod);
              setAiOpen(true);
            }}
            onOpenAndroidApp={() => setAndroidModalOpen(true)}
            onNotifyToast={showToast}
            savedProfile={savedProfile}
            onSaveProfile={handleSaveProfile}
            wishlistIds={wishlistIds}
            onToggleWishlist={handleToggleWishlist}
            productReviews={productReviews}
            purchasedProductIds={purchasedProductIds}
            isCustomerAuthenticated={isCustomerAuthenticated}
            onSubmitProductReview={handleSubmitProductReview}
          />
        )}

        {view === 'custom' && (
          <CustomOrderCalculator
            settings={settings}
            prefill={customPrefill}
            onAddToCart={handleAddToCart}
            onBookMeasurement={() => {
              setBookingInitialTab('नाप');
              navigateTo('booking');
            }}
            onOpenAI={() => {
              setAiProduct(null);
              setAiOpen(true);
            }}
          />
        )}

        {view === 'booking' && (
          <BookingView
            initialTab={bookingInitialTab}
            bookings={bookings}
            settings={settings}
            savedProfile={savedProfile}
            isCustomerAuthenticated={isCustomerAuthenticated}
            customerPhone={customerPhone || savedProfile?.phone || ''}
            onCustomerAuthenticated={handleCustomerAuthenticated}
            onSignInGoogle={handleGoogleSignIn}
            onSaveProfile={handleSaveProfile}
            onCreateBooking={handleCreateBooking}
            onSubmitBookingReview={(bookingId, rating, review) => {
              const safeRating = Math.min(5, Math.max(1, Math.round(rating)));
              const safeReview = review.trim();
              setBookings((prev) =>
                prev.map((b) => (b.id === bookingId ? { ...b, rating: safeRating, review: safeReview } : b))
              );
              if (firebaseUser) {
                void (async () => {
                  try {
                    await updateDoc(doc(db, 'bookings', bookingId), {
                      rating: safeRating,
                      review: safeReview,
                    });
                  } catch (err) {
                    logFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
                  }
                })();
              }
              showToast('आपकी रेटिंग व समीक्षा सेव हो गई। धन्यवाद!');
            }}
          />
        )}

        {view === 'tracking' && (
          <OrderTrackingView
            orders={orders}
            notifications={notifications}
            settings={settings}
            highlightedOrderId={highlightedOrderId}
            isCustomerAuthenticated={isCustomerAuthenticated}
            customerPhone={customerPhone || savedProfile?.phone || ''}
            customerEmail={firebaseUserEmail}
            isFirebaseMasterAdmin={isFirebaseMasterAdmin}
            productReviews={productReviews}
            onCustomerAuthenticated={handleCustomerAuthenticated}
            onCustomerLogout={handleUnifiedLogout}
            onSignInGoogle={handleGoogleSignIn}
            onOpenAdminPanel={isAdminSessionActive ? () => navigateTo('admin') : undefined}
            onSubmitProductReview={handleSubmitProductReview}
            onMarkNotificationRead={(id) =>
              setNotifications((prev) =>
                prev.map((n) => (n.id === id ? { ...n, read: true } : n))
              )
            }
            onMarkAllNotificationsRead={() =>
              setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
            }
            onBookInstallation={() => {
              setBookingInitialTab('इंस्टॉलेशन');
              navigateTo('booking');
            }}
            onSubmitOrderReview={(orderId, rating, review) => {
              const safeRating = Math.min(5, Math.max(1, Math.round(rating)));
              const safeReview = review.trim();
              setOrders((prev) =>
                prev.map((o) => (o.id === orderId ? { ...o, rating: safeRating, review: safeReview } : o))
              );
              if (firebaseUser) {
                void (async () => {
                  try {
                    await updateDoc(doc(db, 'orders', orderId), {
                      rating: safeRating,
                      review: safeReview,
                    });
                  } catch (err) {
                    logFirestoreError(err, OperationType.UPDATE, `orders/${orderId}`);
                  }
                })();
              }
              showToast('आपकी रेटिंग व फ़ीडबैक दर्ज हो गया। धन्यवाद!');
            }}
          />
        )}

        {view === 'info' && (
          <StoreInfoPoliciesView
            settings={settings}
            onNavigateBooking={() => {
              setBookingInitialTab('नाप');
              navigateTo('booking');
            }}
          />
        )}

        {view === 'admin' && (
          <AdminPanel
            adminToken={adminToken}
            onAdminTokenChange={setAdminToken}
            firebaseUser={firebaseUser}
            isFirebaseMasterAdmin={isFirebaseMasterAdmin}
            onGoogleAdminLogin={handleGoogleSignIn}
            onGoogleLogout={handleUnifiedLogout}
            initialTab={adminInitialTab}
            products={products}
            orders={orders}
            bookings={bookings}
            settings={settings}
            onAddProduct={async (prod) => {
              if (!isAdminSessionActive) {
                showToast('पर्दे व फ़ोटो जोड़ने के लिए एडमिन लॉगिन आवश्यक है।');
                return false;
              }
              const newProd: CurtainProduct = stripUndefined({
                ...prod,
                id: `cur-${Date.now().toString().slice(-5)}`,
                stock: Math.max(0, Math.round(prod.stock)),
                gsm: Math.max(0, Math.round(prod.gsm ?? 220)),
              });

              let firestoreSaved = false;
              if (isFirebaseMasterAdmin) {
                try {
                  await setDoc(doc(db, 'products', newProd.id), newProd);
                  firestoreSaved = true;
                } catch (err) {
                  logFirestoreError(err, OperationType.CREATE, `products/${newProd.id}`);
                  showToast(formatFirestoreWriteErrorHindi(err));
                  return false;
                }
              }

              const bearer = await getAdminBearerToken();
              if (bearer) {
                try {
                  const res = await fetch('/api/admin/products', {
                    method: 'POST',
                    headers: {
                      Authorization: `Bearer ${bearer}`,
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(newProd),
                  });
                  if (!res.ok && !firestoreSaved) {
                    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
                    showToast(errBody.error || 'पर्दा सर्वर पर सेव नहीं हो सका।');
                    return false;
                  }
                } catch {
                  if (!firestoreSaved) {
                    showToast('सर्वर से संपर्क नहीं हो सका।');
                    return false;
                  }
                }
              }

              serverCatalogRef.current = {
                products: [
                  newProd,
                  ...serverCatalogRef.current.products.filter((x) => x.id !== newProd.id),
                ],
                deletedProductIds: serverCatalogRef.current.deletedProductIds.filter(
                  (d) => d !== newProd.id
                ),
              };
              setProducts((prev) => [newProd, ...prev.filter((p) => p.id !== newProd.id)]);
              showToast(`नया पर्दा "${newProd.name}" कैटलॉग में सेव हो गया!`);
              return true;
            }}
            onUpdateProduct={async (id, patch) => {
              if (!isAdminSessionActive) {
                showToast('दाम, नाम, फ़ोटो या स्टॉक बदलने के लिए एडमिन लॉगिन आवश्यक है।');
                return false;
              }
              const target = products.find((p) => p.id === id);
              if (!target) return false;
              const updatedProd = stripUndefined({
                ...target,
                ...patch,
                id,
                stock: Math.max(0, Math.round(patch.stock ?? target.stock)),
                gsm: Math.max(0, Math.round(patch.gsm ?? target.gsm ?? 220)),
              });

              let firestoreSaved = false;
              if (isFirebaseMasterAdmin) {
                try {
                  await setDoc(doc(db, 'products', id), updatedProd, { merge: true });
                  firestoreSaved = true;
                } catch (err) {
                  logFirestoreError(err, OperationType.UPDATE, `products/${id}`);
                  showToast(formatFirestoreWriteErrorHindi(err));
                  return false;
                }
              }

              const bearer = await getAdminBearerToken();
              if (bearer) {
                try {
                  const res = await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
                    method: 'PATCH',
                    headers: {
                      Authorization: `Bearer ${bearer}`,
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify(updatedProd),
                  });
                  if (!res.ok && !firestoreSaved) {
                    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
                    showToast(errBody.error || 'बदलाव सर्वर पर सेव नहीं हो सका।');
                    return false;
                  }
                } catch {
                  if (!firestoreSaved) {
                    showToast('सर्वर से संपर्क नहीं हो सका।');
                    return false;
                  }
                }
              }

              serverCatalogRef.current = {
                products: [
                  updatedProd,
                  ...serverCatalogRef.current.products.filter((x) => x.id !== id),
                ],
                deletedProductIds: serverCatalogRef.current.deletedProductIds.filter((d) => d !== id),
              };
              setProducts((prev) => prev.map((p) => (p.id === id ? updatedProd : p)));
              showToast(`"${updatedProd.name}" का बदलाव सेव हो गया!`);
              return true;
            }}
            onDeleteProduct={async (id) => {
              if (!isAdminSessionActive) {
                showToast('पर्दा हटाने के लिए एडमिन लॉगिन आवश्यक है।');
                return false;
              }
              let firestoreDeleted = false;
              if (isFirebaseMasterAdmin) {
                try {
                  await deleteDoc(doc(db, 'products', id));
                  firestoreDeleted = true;
                } catch (err) {
                  logFirestoreError(err, OperationType.DELETE, `products/${id}`);
                  showToast(formatFirestoreWriteErrorHindi(err));
                  return false;
                }
              }

              const bearer = await getAdminBearerToken();
              if (bearer) {
                try {
                  await fetch(`/api/admin/products/${encodeURIComponent(id)}`, {
                    method: 'DELETE',
                    headers: { Authorization: `Bearer ${bearer}` },
                  });
                } catch {
                  if (!firestoreDeleted) {
                    showToast('उत्पाद हटाने में नेटवर्क त्रुटि आई।');
                    return false;
                  }
                }
              }

              const nextDeleted = Array.from(
                new Set([...serverCatalogRef.current.deletedProductIds, id])
              );
              serverCatalogRef.current = {
                products: serverCatalogRef.current.products.filter((x) => x.id !== id),
                deletedProductIds: nextDeleted,
              };
              setProducts((prev) => prev.filter((p) => p.id !== id));
              showToast('पर्दा कैटलॉग से हटाया गया।');
              return true;
            }}
            onUpdateOrderStatus={handleUpdateOrderStatus}
            onRecalculateOrderMeasurement={handleRecalculateOrderMeasurement}
            onUpdateBookingStatus={(bookingId, status: BookingStatus) => {
              if (!isAdminSessionActive) {
                showToast('बुकिंग स्थिति बदलने के लिए एडमिन लॉगिन आवश्यक है।');
                return;
              }
              setBookings((prev) =>
                prev.map((b) => (b.id === bookingId ? { ...b, status } : b))
              );
              void (async () => {
                const bearer = await getAdminBearerToken();
                if (bearer) {
                  fetch(`/api/admin/bookings/${encodeURIComponent(bookingId)}/status`, {
                    method: 'PATCH',
                    headers: {
                      Authorization: `Bearer ${bearer}`,
                      'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ status }),
                  }).catch(() => {});
                }
              })();
              if (isFirebaseMasterAdmin) {
                void (async () => {
                  try {
                    await updateDoc(doc(db, 'bookings', bookingId), { status });
                  } catch (err) {
                    logFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
                  }
                })();
              }
              pushNotification(
                `बुकिंग ${bookingId} अपडेट: ${status}`,
                `बुकिंग की स्थिति अब "${status}" है।`,
                'booking',
                bookingId
              );
              showToast(`बुकिंग ${bookingId} अपडेट हुई।`);
            }}
            onSaveSettings={async (next) => {
              if (!isAdminSessionActive) {
                showToast('सेटिंग्स सेव करने के लिए एडमिन लॉगिन आवश्यक है।');
                return false;
              }
              const cleaned = stripUndefined(next);
              if (isFirebaseMasterAdmin) {
                try {
                  await setDoc(doc(db, 'settings', 'store'), cleaned, { merge: true });
                } catch (err) {
                  logFirestoreError(err, OperationType.WRITE, 'settings/store');
                  showToast(formatFirestoreWriteErrorHindi(err));
                  return false;
                }
              }
              const bearer = await getAdminBearerToken();
              if (bearer) {
                fetch('/api/admin/settings', {
                  method: 'PUT',
                  headers: {
                    Authorization: `Bearer ${bearer}`,
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify(cleaned),
                }).catch(() => {});
              }
              setSettings(cleaned);
              showToast('संपर्क, ऑफ़र व विकल्प सेटिंग्स सेव हो गईं।');
              return true;
            }}
            onResetDemoData={async () => {
              if (!isAdminSessionActive) {
                showToast('डेटा रीसेट करने के लिए एडमिन लॉगिन आवश्यक है।');
                return false;
              }
              if (isFirebaseMasterAdmin) {
                try {
                  await setDoc(doc(db, 'settings', 'store'), stripUndefined(INITIAL_SETTINGS));
                } catch (err) {
                  logFirestoreError(err, OperationType.WRITE, 'settings/store');
                  showToast(formatFirestoreWriteErrorHindi(err));
                  return false;
                }
              }
              const bearer = await getAdminBearerToken();
              if (bearer) {
                await fetch('/api/admin/catalog/reset', {
                  method: 'POST',
                  headers: { Authorization: `Bearer ${bearer}` },
                }).catch(() => {});
              }
              serverCatalogRef.current = { products: [], deletedProductIds: [] };
              setSettings(INITIAL_SETTINGS);
              setCart([]);
              showToast('स्टोर सेटिंग्स डिफ़ॉल्ट पर रीसेट कर दी गईं।');
              return true;
            }}
          />
        )}
      </main>

      {/* Footer with Shop Address (पचास फीट रोड, काँकरोली, राजसमंद), Contact & Policy */}
      <footer className="border-t border-[#E5E3DD] bg-[#F3F2EE] mt-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-12 gap-8">
          <div className="md:col-span-5 space-y-2.5">
            <div>
              <p className="text-lg font-semibold text-[#18181B] font-display">
                {settings.storeName}
              </p>
              <p className="text-xs font-medium text-[#115E59] mt-0.5">
                {STUDIO_CONTACTS.tagline}
              </p>
            </div>
            <p className="text-xs sm:text-sm text-[#52525B] inline-flex items-start gap-1.5">
              <MapPin className="w-4 h-4 text-[#115E59] shrink-0 mt-0.5" />
              <span>{settings.shopAddress}</span>
            </p>
            <p className="text-xs text-[#71717A] leading-relaxed">
              {settings.customReturnPolicy}
            </p>
            <div className="pt-2 flex flex-wrap gap-2.5">
              <a
                href={buildTelUrl(settings.supportPhone)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] bg-white border border-[#D6D3CD] rounded-lg"
              >
                <Phone className="w-3.5 h-3.5 text-[#115E59]" />
                <span>{isEn ? `Call ${settings.supportContactName}` : `कॉल: ${settings.supportContactName}`}</span>
              </a>
              <a
                href={buildGeneralWhatsAppUrl(settings.whatsappPhone)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#15803D] rounded-lg"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{isEn ? 'WhatsApp Orders' : 'व्हाट्सएप ऑर्डर'}</span>
              </a>
              <a
                href={buildTelUrl(settings.installationPhone)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#18181B] bg-white border border-[#D6D3CD] rounded-lg"
              >
                <Phone className="w-3.5 h-3.5 text-[#115E59]" />
                <span>{isEn ? `Fitting: ${settings.installationContactName}` : `फ़िटिंग कॉल: ${settings.installationContactName}`}</span>
              </a>
            </div>
          </div>

          <div className="md:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
            <div className="space-y-2">
              <p className="font-semibold text-[#18181B]">
                {isEn ? 'Contact & Service Area (Rajsamand & Kankroli)' : 'संपर्क और सेवा क्षेत्र (राजसमंद व काँकरोली)'}
              </p>
              <p className="text-[#52525B] tabular-nums">
                {isEn ? 'Orders & Curtain Making' : 'पर्दे व ऑर्डर'}: {settings.supportContactName} ({settings.supportPhone})
              </p>
              <p className="text-[#52525B] tabular-nums">
                {isEn ? 'WhatsApp Orders' : 'व्हाट्सएप ऑर्डर'}: {settings.whatsappPhone}
              </p>
              <p className="text-[#52525B] tabular-nums">
                {isEn ? 'Fitting & Installation' : 'फ़िटिंग और इंस्टॉलेशन'}: {settings.installationContactName} ({settings.installationPhone})
              </p>
              <p className="text-[#52525B] inline-flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#115E59]" />
                {settings.email ? (
                  <a href={`mailto:${settings.email}`} className="hover:underline">
                    {settings.email}
                  </a>
                ) : (
                  <span className="text-[#71717A]">
                    {isEn ? 'Email: Add anytime in Admin Settings' : 'ईमेल: एडमिन सेटिंग्स से जोड़ें'}
                  </span>
                )}
              </p>
            </div>

            <div className="space-y-2">
              <p className="font-semibold text-[#18181B]">
                {isEn ? 'Quick Links' : 'त्वरित नेविगेशन'}
              </p>
              <div className="flex flex-col items-start gap-1.5 text-[#52525B]">
                <button type="button" onClick={() => navigateTo('catalog')} className="hover:text-[#18181B] cursor-pointer">
                  {isEn ? 'Curtain Catalog' : 'पर्दों का कैटलॉग'}
                </button>
                <button type="button" onClick={() => navigateTo('custom')} className="hover:text-[#18181B] cursor-pointer">
                  {isEn ? 'Custom Size Calculator' : 'कस्टम साइज़ व दाम कैलकुलेटर'}
                </button>
                <button type="button" onClick={() => navigateTo('booking')} className="hover:text-[#18181B] cursor-pointer">
                  {isEn ? 'Measurement & Fitting Booking' : 'नाप व इंस्टॉलेशन बुकिंग'}
                </button>
                <button type="button" onClick={() => navigateTo('tracking')} className="hover:text-[#18181B] cursor-pointer">
                  {isEn ? 'My Orders & 7-Stage Tracking' : 'मेरे ऑर्डर व 7-चरणीय ट्रैकिंग'}
                </button>
                <button type="button" onClick={() => navigateTo('info')} className="hover:text-[#18181B] cursor-pointer">
                  {isEn ? 'Return Policy, About Us & Contact' : 'रिटर्न/रिफ़ंड नीति, हमारे बारे में व संपर्क'}
                </button>
                {isAdminSessionActive && (
                  <button
                    type="button"
                    onClick={() => navigateTo('admin')}
                    className="inline-flex items-center gap-1.5 font-semibold text-[#115E59] hover:underline pt-0.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Master Admin Panel' : 'मास्टर एडमिन पैनल'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setAndroidModalOpen(true)}
                  className="inline-flex items-center gap-1.5 font-medium text-[#115E59] hover:underline pt-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Download Android App (.apk)' : 'Android App / APK डाउनलोड करें'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </footer>

      {/* Android App & APK Download Modal */}
      <AndroidAppModal
        isOpen={androidModalOpen}
        onClose={() => setAndroidModalOpen(false)}
        lang={lang}
        settings={settings}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isIOS={isIOS}
        onInstallPWA={install}
        savedProfile={savedProfile}
        onSaveProfile={handleSaveProfile}
        onOpenAdminApkTab={
          isAdminSessionActive
            ? () => {
                setAdminInitialTab('android');
                navigateTo('admin');
              }
            : undefined
        }
      />

      {!isOnline && (
        <div
          role="status"
          className="fixed bottom-5 left-5 z-50 inline-flex items-center gap-2 rounded-xl bg-[#92400E] px-3.5 py-2 text-xs font-medium text-white shadow-lg"
        >
          <WifiOff className="w-3.5 h-3.5" />
          <span>{isEn ? 'Offline Mode — Cached catalog active' : 'ऑफ़लाइन मोड — सेव किया गया कैटलॉग चालू है'}</span>
        </div>
      )}

      {/* Cart Drawer */}
      <CartDrawer
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        items={cart}
        settings={settings}
        couponUses={couponUses}
        savedProfile={savedProfile}
        userEmail={firebaseUser?.email}
        isCustomerAuthenticated={isCustomerAuthenticated}
        customerPhone={customerPhone || savedProfile?.phone || ''}
        onCustomerAuthenticated={handleCustomerAuthenticated}
        onSignInGoogle={handleGoogleSignIn}
        onSaveProfile={handleSaveProfile}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveCartItem}
        onPlaceOrder={handlePlaceOrder}
        onOrderCreated={(orderId) => {
          setHighlightedOrderId(orderId);
          navigateTo('tracking');
        }}
      />

      {/* AI Curtain Assistant Drawer */}
      <AIAssistantDrawer
        isOpen={aiOpen}
        onClose={() => setAiOpen(false)}
        activeProduct={aiProduct}
        catalog={products}
        addonsPricing={settings.addonsPricing}
        settings={settings}
        onSelectProduct={(prod) => {
          setExternalSelectedProduct(prod);
          navigateTo('catalog');
        }}
        onApplySuggestedOptions={(opts) => {
          setPendingSuggestedOptions(opts);
          showToast('AI सलाह के अनुसार विकल्प आपके पर्दे में जोड़ दिए गए हैं!');
        }}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 bg-[#18181B] text-white text-xs sm:text-sm px-4 py-3 rounded-xl shadow-lg max-w-sm"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
