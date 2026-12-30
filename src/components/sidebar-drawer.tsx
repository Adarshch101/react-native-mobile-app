import { router, type Href } from 'expo-router';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  Animated,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../auth/auth-context';
import { triggerHaptic } from '../lib/haptics';
import { signOut } from '../services/auth-api';
import { usePreferences } from '../store/preferences-context';
import { useCart, useWishlist } from '../store/store-context';
import { useToast } from './toast';

const serifFont = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' });

type SidebarItem = {
  id: string;
  label: string;
  subtitle?: string;
  icon: string;
  href: Href;
  badge?: number;
};

type SidebarSection = {
  title: string;
  items: SidebarItem[];
};

type SidebarContextValue = {
  isOpen: boolean;
  openSidebar: () => void;
  closeSidebar: () => void;
};

const SidebarContext = createContext<SidebarContextValue | null>(null);

function SidebarDrawerContent({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { user, role, isAdmin } = useAuth();
  const { colors, currency, themePreference } = usePreferences();
  const { cartCount } = useCart();
  const { wishlist, comparison } = useWishlist();
  const { showToast } = useToast();
  const [signingOut, setSigningOut] = useState(false);

  const drawerWidth = Math.min(324, Math.round(width * 0.84));
  const [progress] = useState(() => new Animated.Value(0));
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      setMounted(true);
      progress.setValue(0);
      Animated.timing(progress, {
        toValue: 1,
        duration: 240,
        useNativeDriver: true,
      }).start();
    });
    return () => {
      cancelled = true;
    };
  }, [progress, visible]);

  const animateClose = useCallback(
    (afterClose?: () => void) => {
      Animated.timing(progress, {
        toValue: 0,
        duration: 190,
        useNativeDriver: true,
      }).start(() => {
        setMounted(false);
        onClose();
        afterClose?.();
      });
    },
    [onClose, progress],
  );

  const navigate = (href: Href) => {
    triggerHaptic('light');
    animateClose(() => {
      router.push(href);
    });
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      triggerHaptic('light');
      animateClose(() => {
        showToast('Signed out.');
        router.replace('/');
      });
    } catch {
      showToast('Could not sign out right now.');
    } finally {
      setSigningOut(false);
    }
  };

  const sections = useMemo<SidebarSection[]>(() => {
    const exploreItems: SidebarItem[] = [
      { id: 'home', label: 'Home', icon: '⌂', href: '/' },
      { id: 'shop', label: 'Shop collection', icon: '⌕', href: '/shop' },
      { id: 'discover', label: 'Discover quiz', icon: '✦', href: '/discover' },
      {
        id: 'compare',
        label: 'Compare products',
        icon: '⇄',
        href: '/compare',
        badge: comparison.length || undefined,
      },
      {
        id: 'wishlist',
        label: 'Saved items',
        icon: '♡',
        href: '/wishlist',
        badge: wishlist.length || undefined,
      },
      {
        id: 'cart',
        label: 'Cart',
        icon: '◫',
        href: '/cart',
        badge: cartCount || undefined,
      },
    ];

    if (!user) {
      return [
        { title: 'EXPLORE', items: exploreItems },
        {
          title: 'PREFERENCES',
          items: [
            {
              id: 'appearance',
              label: 'Account & preferences',
              subtitle: `Theme: ${themePreference} · ${currency}`,
              icon: '◐',
              href: '/account',
            },
          ],
        },
      ];
    }

    const accountItems: SidebarItem[] = [
      {
        id: 'account',
        label: 'Profile & settings',
        subtitle: `Theme: ${themePreference} · ${currency}`,
        icon: '◎',
        href: '/account',
      },
      { id: 'orders', label: 'My orders', icon: '▤', href: '/orders' },
      { id: 'addresses', label: 'Saved addresses', icon: '⌖', href: '/addresses' },
      { id: 'alerts', label: 'Price & stock alerts', icon: '◔', href: '/alerts' },
      { id: 'notifications', label: 'Notifications', icon: '◉', href: '/notifications' },
    ];

    if (isAdmin) {
      return [];
    }

    return [
      { title: 'MY ACCOUNT', items: accountItems },
      { title: 'EXPLORE', items: exploreItems },
    ];
  }, [cartCount, comparison.length, currency, isAdmin, themePreference, user, wishlist.length]);

  const initial = user?.email ? user.email.charAt(0).toUpperCase() : 'G';
  const roleLabel = user ? role.toUpperCase() : 'GUEST';
  const activeText = { color: colors.isDark ? '#141714' : '#FFFFFF' };

  if (!mounted && !visible) return null;

  return (
    <Modal
      transparent
      visible={mounted}
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => animateClose()}
    >
      <View style={styles.root}>
        <Animated.View
          style={[
            styles.backdrop,
            {
              opacity: progress.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 1],
              }),
            },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close menu"
            style={StyleSheet.absoluteFill}
            onPress={() => animateClose()}
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawer,
            {
              width: drawerWidth,
              backgroundColor: colors.paper,
              borderLeftColor: colors.line,
              paddingTop: Math.max(insets.top, 14),
              paddingBottom: Math.max(insets.bottom, 16),
              transform: [
                {
                  translateX: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [drawerWidth, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.line }]}>
            <View style={styles.identityRow}>
              <View
                style={[
                  styles.avatar,
                  { backgroundColor: isAdmin ? colors.orange : colors.green },
                ]}
              >
                <Text style={[styles.avatarText, { color: '#FFFFFF' }]}>{initial}</Text>
              </View>
              <View style={styles.identityCopy}>
                <Text style={[styles.brandTitle, { color: colors.ink }]} numberOfLines={1}>
                  {user ? (user.email ?? 'Goodkind member') : 'goodkind.'}
                </Text>
                <View
                  style={[
                    styles.rolePill,
                    {
                      backgroundColor: isAdmin
                        ? colors.orange
                        : user
                          ? colors.paleGreen
                          : colors.white,
                      borderColor: isAdmin ? colors.orange : colors.line,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.roleText,
                      {
                        color: isAdmin
                          ? '#FFFFFF'
                          : user
                            ? colors.green
                            : colors.muted,
                      },
                    ]}
                  >
                    {roleLabel}
                  </Text>
                </View>
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close menu"
              hitSlop={6}
              onPress={() => animateClose()}
              style={[styles.closeButton, { backgroundColor: colors.white, borderColor: colors.line }]}
            >
              <Text style={[styles.closeText, { color: colors.ink }]}>×</Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {!user ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => navigate('/account')}
                style={[styles.signInBanner, { backgroundColor: colors.green }]}
              >
                <Text style={[styles.signInTitle, activeText]}>Sign in or create account</Text>
                <Text style={[styles.signInSub, activeText]}>
                  Track orders, save addresses & earn rewards
                </Text>
              </Pressable>
            ) : null}

            {sections.length === 0 && isAdmin ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.white, borderColor: colors.line }]}>
                <Text style={[styles.emptyTitle, { color: colors.ink }]}>Admin sidebar ready</Text>
                <Text style={[styles.emptyText, { color: colors.muted }]}>
                  Admin sections have been cleared so you can add them one by one.
                </Text>
              </View>
            ) : null}

            {sections.map((section) => (
              <View key={section.title} style={styles.section}>
                <Text style={[styles.sectionTitle, { color: colors.muted }]}>{section.title}</Text>
                <View
                  style={[
                    styles.sectionCard,
                    { backgroundColor: colors.white, borderColor: colors.line },
                  ]}
                >
                  {section.items.map((item, idx) => (
                    <Pressable
                      key={item.id}
                      accessibilityRole="button"
                      onPress={() => navigate(item.href)}
                      style={[
                        styles.row,
                        idx < section.items.length - 1 && {
                          borderBottomWidth: StyleSheet.hairlineWidth,
                          borderBottomColor: colors.line,
                        },
                      ]}
                    >
                      <View style={[styles.rowIconBox, { backgroundColor: colors.paleGreen }]}>
                        <Text style={[styles.rowIcon, { color: colors.green }]}>{item.icon}</Text>
                      </View>
                      <View style={styles.rowCopy}>
                        <Text style={[styles.rowLabel, { color: colors.ink }]}>{item.label}</Text>
                        {item.subtitle ? (
                          <Text style={[styles.rowSub, { color: colors.muted }]} numberOfLines={1}>
                            {item.subtitle}
                          </Text>
                        ) : null}
                      </View>
                      {item.badge ? (
                        <View style={[styles.badge, { backgroundColor: colors.orange }]}>
                          <Text style={styles.badgeText}>{item.badge}</Text>
                        </View>
                      ) : (
                        <Text style={[styles.chevron, { color: colors.muted }]}>›</Text>
                      )}
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
          </ScrollView>

          {user ? (
            <View style={[styles.footer, { borderTopColor: colors.line }]}>
              <Pressable
                accessibilityRole="button"
                disabled={signingOut}
                onPress={() => void handleSignOut()}
                style={[styles.signOutButton, { backgroundColor: colors.dangerBg }]}
              >
                <Text style={[styles.signOutText, { color: colors.danger }]}>
                  {signingOut ? 'Signing out…' : 'Sign out'}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </Animated.View>
      </View>
    </Modal>
  );
}

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);

  const openSidebar = useCallback(() => {
    triggerHaptic('light');
    setIsOpen(true);
  }, []);

  const closeSidebar = useCallback(() => {
    setIsOpen(false);
  }, []);

  const value = useMemo(
    () => ({ isOpen, openSidebar, closeSidebar }),
    [closeSidebar, isOpen, openSidebar],
  );

  return (
    <SidebarContext.Provider value={value}>
      {children}
      <SidebarDrawerContent visible={isOpen} onClose={closeSidebar} />
    </SidebarContext.Provider>
  );
}

export function useSidebar() {
  const context = useContext(SidebarContext);
  if (!context) throw new Error('useSidebar must be used within SidebarProvider.');
  return context;
}

const styles = StyleSheet.create({
  root: { flex: 1, flexDirection: 'row', justifyContent: 'flex-end' },
  backdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(18, 22, 18, 0.42)',
  },
  drawer: {
    height: '100%',
    borderLeftWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000000',
    shadowOffset: { width: -6, height: 0 },
    shadowOpacity: 0.16,
    shadowRadius: 18,
    elevation: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 18,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  identityRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '700' },
  identityCopy: { flex: 1, gap: 4 },
  brandTitle: { fontFamily: serifFont, fontSize: 16, fontWeight: '600' },
  rolePill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  roleText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: { fontSize: 22, lineHeight: 24 },
  scrollContent: { padding: 16, gap: 16 },
  signInBanner: { borderRadius: 14, padding: 15 },
  signInTitle: { fontSize: 15, fontWeight: '700' },
  signInSub: { fontSize: 12, opacity: 0.88, marginTop: 3 },
  emptyCard: { borderWidth: 1, borderRadius: 14, padding: 18, alignItems: 'center' },
  emptyTitle: { fontSize: 14, fontWeight: '700' },
  emptyText: { fontSize: 12.5, lineHeight: 18, textAlign: 'center', marginTop: 6 },
  section: { gap: 8 },
  sectionTitle: { fontSize: 11, fontWeight: '700', letterSpacing: 1.1, paddingHorizontal: 4 },
  sectionCard: { borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  rowIconBox: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowIcon: { fontSize: 15, fontWeight: '600' },
  rowCopy: { flex: 1 },
  rowLabel: { fontSize: 14, fontWeight: '600' },
  rowSub: { fontSize: 11.5, marginTop: 1 },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  chevron: { fontSize: 20, lineHeight: 22 },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  signOutButton: {
    minHeight: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signOutText: { fontSize: 14, fontWeight: '700' },
});
