import { Tabs } from 'expo-router';
import { StyleSheet, View, useWindowDimensions, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePreferences } from '../../store/preferences-context';
import { useCart, useWishlist } from '../../store/store-context';

type TabName = 'index' | 'shop' | 'wishlist' | 'cart' | 'account';

const tabItems: { name: TabName; title: string }[] = [
  { name: 'index', title: 'Home' },
  { name: 'shop', title: 'Shop' },
  { name: 'wishlist', title: 'Saved' },
  { name: 'cart', title: 'Cart' },
  { name: 'account', title: 'Account' },
];

function TabIcon({ name, color, focused }: { name: TabName; color: ColorValue; focused: boolean }) {
  const stroke = focused ? 2 : 1.6;
  switch (name) {
    case 'index':
      return (
        <View style={styles.iconBox}>
          <View style={[styles.roof, { borderColor: color, borderTopWidth: stroke, borderLeftWidth: stroke }]} />
          <View style={[styles.houseBody, { borderColor: color, borderWidth: stroke }]} />
        </View>
      );
    case 'shop':
      return (
        <View style={styles.iconBox}>
          <View style={[styles.lens, { borderColor: color, borderWidth: stroke }]} />
          <View style={[styles.handle, { backgroundColor: color, height: stroke }]} />
        </View>
      );
    case 'wishlist':
      return (
        <View style={styles.iconBox}>
          <View style={[styles.heartLeft, { borderColor: color, borderWidth: stroke, backgroundColor: focused ? color : 'transparent' }]} />
          <View style={[styles.heartRight, { borderColor: color, borderWidth: stroke, backgroundColor: focused ? color : 'transparent' }]} />
          <View style={[styles.heartBottom, { borderColor: color, borderRightWidth: stroke, borderBottomWidth: stroke, backgroundColor: focused ? color : 'transparent' }]} />
        </View>
      );
    case 'cart':
      return (
        <View style={styles.iconBox}>
          <View style={[styles.bagHandle, { borderColor: color, borderWidth: stroke }]} />
          <View style={[styles.bagBody, { borderColor: color, borderWidth: stroke, backgroundColor: focused ? color : 'transparent' }]} />
        </View>
      );
    case 'account':
      return (
        <View style={styles.iconBox}>
          <View style={[styles.head, { borderColor: color, borderWidth: stroke, backgroundColor: focused ? color : 'transparent' }]} />
          <View style={[styles.shoulders, { borderColor: color, borderWidth: stroke, borderBottomWidth: 0 }]} />
        </View>
      );
  }
}

export default function TabLayout() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { cartCount } = useCart();
  const { wishlist } = useWishlist();
  const { colors } = usePreferences();
  const compact = width < 380;
  const bottomPadding = Math.max(insets.bottom, 8);
  const barHeight = (compact ? 56 : 60) + bottomPadding;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.green,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: [styles.label, compact && styles.compactLabel],
        tabBarStyle: [
          styles.tabBar,
          {
            backgroundColor: colors.white,
            borderTopColor: colors.line,
            height: barHeight,
            paddingBottom: bottomPadding,
          },
        ],
        tabBarItemStyle: styles.item,
        tabBarIconStyle: styles.icon,
      }}
    >
      {tabItems.map((item) => (
        <Tabs.Screen
          key={item.name}
          name={item.name}
          options={{
            title: item.title,
            tabBarAccessibilityLabel: item.name === 'cart'
              ? `Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`
              : item.name === 'wishlist'
                ? `Saved items, ${wishlist.length} ${wishlist.length === 1 ? 'item' : 'items'}`
                : item.title,
            tabBarBadge: item.name === 'cart'
              ? cartCount || undefined
              : item.name === 'wishlist'
                ? wishlist.length || undefined
                : undefined,
            tabBarBadgeStyle: [styles.badge, { backgroundColor: colors.orange }],
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name={item.name} color={color} focused={focused} />
            ),
          }}
        />
      ))}
      <Tabs.Screen
        name="orders"
        options={{
          href: null,
          title: 'Orders',
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 6,
  },
  label: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  compactLabel: { fontSize: 10.5 },
  item: { minWidth: 0, paddingHorizontal: 2 },
  badge: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    minWidth: 18,
    height: 18,
    lineHeight: 16,
    borderRadius: 9,
  },
  icon: { marginTop: 2 },
  iconBox: { width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
  roof: {
    width: 12,
    height: 12,
    transform: [{ rotate: '45deg' }],
    marginBottom: -7,
    borderRadius: 1,
  },
  houseBody: {
    width: 13,
    height: 10,
    borderTopWidth: 0,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
  },
  lens: {
    width: 13,
    height: 13,
    borderRadius: 7,
    marginRight: 3,
    marginBottom: 2,
  },
  handle: {
    width: 6,
    borderRadius: 1,
    transform: [{ rotate: '45deg' }],
    marginLeft: 10,
    marginTop: -2,
  },
  heartLeft: {
    position: 'absolute',
    top: 4,
    left: 3.5,
    width: 8.5,
    height: 8.5,
    borderRadius: 4.5,
    borderBottomColor: 'transparent',
    borderRightColor: 'transparent',
  },
  heartRight: {
    position: 'absolute',
    top: 4,
    right: 3.5,
    width: 8.5,
    height: 8.5,
    borderRadius: 4.5,
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
  },
  heartBottom: {
    position: 'absolute',
    top: 7.5,
    width: 10.5,
    height: 10.5,
    transform: [{ rotate: '45deg' }],
    borderBottomRightRadius: 2,
  },
  bagHandle: {
    width: 8,
    height: 6,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderBottomWidth: 0,
    marginBottom: -1,
  },
  bagBody: {
    width: 15,
    height: 12,
    borderRadius: 2.5,
  },
  doc: {
    width: 14,
    height: 16,
    borderRadius: 2.5,
    justifyContent: 'center',
    paddingHorizontal: 2.5,
    gap: 3,
  },
  docLine: { height: 1.5, width: '100%', borderRadius: 1 },
  docLineShort: { height: 1.5, width: '65%', borderRadius: 1 },
  head: { width: 8, height: 8, borderRadius: 4, marginBottom: 2 },
  shoulders: {
    width: 14,
    height: 7,
    borderTopLeftRadius: 7,
    borderTopRightRadius: 7,
  },
});
