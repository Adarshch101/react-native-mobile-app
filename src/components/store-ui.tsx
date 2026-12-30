import { Link, router } from 'expo-router';
import type { ReactNode } from 'react';
import { memo, useMemo, useState } from 'react';
import {
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import type { Product } from '../data/products';
import { triggerHaptic } from '../lib/haptics';
import { usePreferences } from '../store/preferences-context';
import { useCart, useWishlist } from '../store/store-context';
import { CachedImage } from './cached-image';
import { useToast } from './toast';

export const theme = {
  ink: '#20231F',
  muted: '#6E7269',
  paper: '#F8F7F2',
  white: '#FFFFFF',
  green: '#3D5946',
  paleGreen: '#E8ECE5',
  line: '#E6E4DC',
  orange: '#D98758',
  danger: '#A84032',
};

export const serifFont = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export function getGridMetrics(width: number) {
  const columns = width >= 1000 ? 4 : width >= 650 ? 3 : 2;
  const sidePadding = width >= 900 ? 32 : 16;
  const gap = 12;
  const containerWidth = Math.min(width, 960);
  const cardWidth = (containerWidth - sidePadding * 2 - gap * (columns - 1)) / columns;
  return { columns, sidePadding, gap, cardWidth };
}

export function Screen({
  children,
  scroll = true,
  edges = ['top', 'left', 'right', 'bottom'],
  keyboardAware = false,
  contentStyle,
  refreshing,
  onRefresh,
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  keyboardAware?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const { width } = useWindowDimensions();
  const { colors } = usePreferences();
  const sidePadding = width >= 900 ? 32 : 16;

  if (!scroll) {
    return (
      <SafeAreaView edges={edges} style={[styles.screen, { backgroundColor: colors.paper }]}>
        <View style={[styles.nonScrollContent, contentStyle]}>{children}</View>
      </SafeAreaView>
    );
  }

  const scrollView = (
    <ScrollView
      contentContainerStyle={[
        styles.content,
        styles.scrollContent,
        { paddingHorizontal: sidePadding },
        contentStyle,
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={onRefresh}
            tintColor={colors.green}
            colors={[colors.green]}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );

  return (
    <SafeAreaView edges={edges} style={[styles.screen, { backgroundColor: colors.paper }]}>
      {keyboardAware ? (
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          {scrollView}
        </KeyboardAvoidingView>
      ) : (
        scrollView
      )}
    </SafeAreaView>
  );
}

function BagGlyph({ color }: { color: string }) {
  return (
    <View style={styles.bagIcon}>
      <View style={[styles.bagHandle, { borderColor: color }]} />
      <View style={[styles.bagBody, { borderColor: color }]} />
    </View>
  );
}

export const PageHeader = memo(function PageHeader({
  title = 'goodkind',
  subtitle,
}: {
  title?: string;
  subtitle?: string;
}) {
  const { cartCount } = useCart();
  const { colors } = usePreferences();
  return (
    <View style={styles.pageHeader}>
      <View style={styles.pageHeaderCopy}>
        <Text style={[styles.brand, { color: colors.ink }]}>{title}<Text style={[styles.brandDot, { color: colors.orange }]}>.</Text></Text>
        {subtitle ? <Text style={[styles.pageSubtitle, { color: colors.muted }]} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      <Link href="/cart" asChild>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`}
          style={StyleSheet.flatten([styles.cartShortcut, { backgroundColor: colors.white, borderColor: colors.line }])}
        >
          <BagGlyph color={colors.green} />
          <Text style={[styles.cartShortcutCount, { color: colors.green }]}>{cartCount}</Text>
        </Pressable>
      </Link>
    </View>
  );
});

export function Heading({
  kicker,
  title,
  description,
  style,
}: {
  kicker?: string;
  title: string;
  description?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { width } = useWindowDimensions();
  const { colors } = usePreferences();
  return (
    <View style={[styles.heading, style]}>
      {kicker ? <Text style={[styles.kicker, { color: colors.green }]}>{kicker}</Text> : null}
      <Text style={[styles.headingTitle, { color: colors.ink }, width < 380 && styles.headingTitleCompact]}>{title}</Text>
      {description ? <Text style={[styles.body, { color: colors.muted }]}>{description}</Text> : null}
    </View>
  );
}

export function ActionButton({
  title,
  onPress,
  secondary = false,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
}: {
  title: string;
  onPress: () => void;
  secondary?: boolean;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const { colors } = usePreferences();
  const [scale] = useState(() => new Animated.Value(1));
  const animateTo = (toValue: number) => {
    Animated.spring(scale, {
      toValue,
      useNativeDriver: true,
      speed: 40,
      bounciness: 6,
    }).start();
  };
  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPressIn={() => animateTo(0.97)}
        onPressOut={() => animateTo(1)}
        onPress={() => {
          triggerHaptic('light');
          onPress();
        }}
        style={[
          styles.actionButton,
          { backgroundColor: colors.green },
          secondary && { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line },
          disabled && styles.buttonDisabled,
        ]}
      >
        <Text
          style={[
            styles.actionButtonText,
            { color: colors.isDark && !secondary ? '#141714' : theme.white },
            secondary && { color: colors.ink },
          ]}
        >
          {title}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

export function TextField({
  label,
  error,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  const { colors } = usePreferences();
  return (
    <View style={styles.field}>
      <Text style={[styles.fieldLabel, { color: colors.ink }]}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={props.accessibilityLabel ?? label}
        accessibilityHint={props.accessibilityHint ?? error}
        placeholderTextColor={colors.muted}
        style={[
          styles.input,
          { backgroundColor: colors.white, borderColor: colors.line, color: colors.ink },
          props.editable === false && { backgroundColor: colors.paper, color: colors.muted },
          props.multiline && styles.multiline,
          props.style,
        ]}
      />
      {error ? <Text style={[styles.fieldError, { color: colors.danger }]}>{error}</Text> : null}
    </View>
  );
}

export function Notice({
  message,
  onDismiss,
  actionTitle,
  onAction,
}: {
  message: string;
  onDismiss: () => void;
  actionTitle?: string;
  onAction?: () => void;
}) {
  const { colors } = usePreferences();
  return (
    <View style={[styles.notice, { backgroundColor: colors.dangerBg, borderColor: colors.dangerBorder }]}>
      <Text style={[styles.noticeText, { color: colors.danger }]}>{message}</Text>
      <View style={styles.noticeActions}>
        {actionTitle && onAction ? (
          <Pressable accessibilityRole="button" onPress={onAction} style={styles.noticeActionButton}>
            <Text style={[styles.noticeActionText, { color: colors.green }]}>{actionTitle}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onDismiss} style={styles.noticeActionButton}>
          <Text style={[styles.noticeDismiss, { color: colors.danger }]}>Dismiss</Text>
        </Pressable>
      </View>
    </View>
  );
}

export const ProductCard = memo(function ProductCard({
  product,
  saved,
  compared,
  toggleSaved,
  toggleCompare,
  addProduct,
  cardWidth,
}: {
  product: Product;
  saved: boolean;
  compared: boolean;
  toggleSaved: (productId: string) => void;
  toggleCompare: (productId: string) => void;
  addProduct: (productId: string, color?: string) => void;
  cardWidth?: number;
}) {
  const { width } = useWindowDimensions();
  const resolvedCardWidth = cardWidth ?? getGridMetrics(width).cardWidth;
  const { colors, formatPrice } = usePreferences();
  const { showToast } = useToast();
  const [heartScale] = useState(() => new Animated.Value(1));
  const lowStock =
    product.stockQuantity !== undefined &&
    product.stockQuantity !== null &&
    product.stockQuantity > 0 &&
    product.stockQuantity <= 5;

  return (
    <View
      style={[
        styles.productCard,
        {
          width: resolvedCardWidth,
          backgroundColor: colors.white,
          borderColor: colors.line,
        },
      ]}
    >
      <Link href={{ pathname: '/product/[id]', params: { id: product.id } }} asChild>
        <Pressable accessibilityRole="button" accessibilityLabel={`View details for ${product.name}`}>
          <View style={[styles.productImageBox, { backgroundColor: colors.paper }]}>
            <CachedImage
              uri={product.image}
              label={product.name}
              style={styles.productImage}
              imageWidth={Math.round(resolvedCardWidth)}
              recyclingKey={product.id}
            />
            {product.badge ? (
              <View style={[styles.productBadge, { backgroundColor: colors.surfaceTint }]}>
                <Text style={[styles.productBadgeText, { color: colors.green }]} numberOfLines={1}>{product.badge}</Text>
              </View>
            ) : null}
          </View>
          <Text style={[styles.productCategory, { color: colors.muted }]} numberOfLines={1}>{product.category.toUpperCase()}</Text>
          <Text style={[styles.productName, { color: colors.ink }]} numberOfLines={2}>{product.name}</Text>
          {product.reviewCount ? (
            <Text style={[styles.productRating, { color: colors.muted }]} numberOfLines={1}>
              <Text style={[styles.ratingStar, { color: colors.orange }]}>★</Text> {product.averageRating?.toFixed(1)} · {product.reviewCount} {product.reviewCount === 1 ? 'review' : 'reviews'}
            </Text>
          ) : null}
        </Pressable>
      </Link>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name}`}
        accessibilityState={{ selected: saved }}
        hitSlop={6}
        onPress={() => {
          triggerHaptic('light');
          Animated.sequence([
            Animated.spring(heartScale, { toValue: 1.32, useNativeDriver: true, speed: 50, bounciness: 12 }),
            Animated.spring(heartScale, { toValue: 1, useNativeDriver: true, speed: 40, bounciness: 8 }),
          ]).start();
          toggleSaved(product.id);
          showToast(saved ? 'Removed from saved items.' : 'Saved for later.');
        }}
        style={[styles.productSave, { backgroundColor: colors.surfaceTint }]}
      >
        <Animated.Text
          style={[
            styles.heart,
            { color: colors.ink, transform: [{ scale: heartScale }] },
            saved && { color: colors.orange },
          ]}
        >
          {saved ? '♥' : '♡'}
        </Animated.Text>
      </Pressable>
      {product.stockQuantity !== undefined && product.stockQuantity !== null ? (
        <Text
          style={[
            styles.productAvailability,
            { color: colors.green },
            lowStock && { color: colors.orange },
            product.stockQuantity === 0 && { color: colors.danger },
          ]}
        >
          {product.stockQuantity === 0
            ? 'Out of stock'
            : lowStock
              ? `Only ${product.stockQuantity} left`
              : 'In stock'}
        </Text>
      ) : null}
      <View style={styles.productCardFooter}>
        <View style={styles.productActions}>
          <Text style={[styles.productPrice, { color: colors.ink }]}>{formatPrice(product.price)}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={product.stockQuantity === 0
              ? `${product.name} is out of stock`
              : `Add ${product.name}, ${product.colors[0] ?? 'Default'} finish, to cart`}
            accessibilityState={{ disabled: product.stockQuantity === 0 }}
            disabled={product.stockQuantity === 0}
            hitSlop={4}
            onPress={() => {
              triggerHaptic('success');
              addProduct(product.id, product.colors[0] ?? 'Default');
              showToast({
                message: `Added ${product.name} to cart.`,
                actionLabel: 'View cart',
                onAction: () => router.push('/cart'),
              });
            }}
            style={[
              styles.productAdd,
              { backgroundColor: colors.paleGreen },
              product.stockQuantity === 0 && styles.buttonDisabled,
            ]}
          >
            <Text style={[styles.productAddText, { color: colors.green }]}>{product.stockQuantity === 0 ? '–' : '＋'}</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`${compared ? 'Remove' : 'Add'} ${product.name} ${compared ? 'from' : 'to'} comparison`}
          accessibilityState={{ checked: compared }}
          onPress={() => {
            triggerHaptic('light');
            toggleCompare(product.id);
          }}
          style={styles.compareProduct}
        >
          <Text style={[styles.compareProductText, { color: colors.green }]}>{compared ? '✓ Comparing' : '+ Compare'}</Text>
        </Pressable>
      </View>
    </View>
  );
});

export const CompareBanner = memo(function CompareBanner() {
  const { comparison } = useWishlist();
  const { colors } = usePreferences();
  if (!comparison.length) return null;
  return (
    <View style={[styles.compareBanner, { backgroundColor: colors.paleGreen }]}>
      <Text style={[styles.compareBannerText, { color: colors.ink }]}>
        {comparison.length} of 3 products selected
      </Text>
      <Link href="/compare" asChild>
        <Pressable accessibilityRole="button" style={styles.compareBannerButton}>
          <Text style={[styles.compareBannerButtonText, { color: colors.green }]}>Compare now →</Text>
        </Pressable>
      </Link>
    </View>
  );
});

export const ProductGrid = memo(function ProductGrid({
  items,
  showCompareBanner = true,
}: {
  items: Product[];
  showCompareBanner?: boolean;
}) {
  const { width } = useWindowDimensions();
  const { cardWidth } = getGridMetrics(width);
  const { wishlist, comparison, toggleSaved, toggleCompare } = useWishlist();
  const { addProduct } = useCart();
  const wishlistSet = useMemo(() => new Set(wishlist), [wishlist]);
  const comparisonSet = useMemo(() => new Set(comparison), [comparison]);
  return (
    <View>
      {showCompareBanner ? <CompareBanner /> : null}
      <View style={styles.productGrid}>
        {items.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            saved={wishlistSet.has(product.id)}
            compared={comparisonSet.has(product.id)}
            toggleSaved={toggleSaved}
            toggleCompare={toggleCompare}
            addProduct={addProduct}
            cardWidth={cardWidth}
          />
        ))}
      </View>
    </View>
  );
});

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const { colors } = usePreferences();
  return (
    <View style={styles.empty}>
      <Text style={[styles.emptyIcon, { color: colors.green }]}>{icon}</Text>
      <Text style={[styles.emptyTitle, { color: colors.ink }]}>{title}</Text>
      <Text style={[styles.emptyDescription, { color: colors.muted }]}>{description}</Text>
      {action ? <View style={styles.emptyAction}>{action}</View> : null}
    </View>
  );
}

const dateFormatter = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });

export function formatDate(value: string) {
  return dateFormatter.format(new Date(value));
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { flex: 1, backgroundColor: theme.paper },
  nonScrollContent: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    paddingTop: 12,
    paddingBottom: 28,
  },
  scrollContent: { flexGrow: 1 },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  pageHeaderCopy: { flex: 1, paddingRight: 12 },
  brand: {
    color: theme.ink,
    fontFamily: serifFont,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: -1.2,
  },
  brandDot: { color: theme.orange },
  pageSubtitle: { color: theme.muted, fontSize: 13, lineHeight: 18, marginTop: 2 },
  cartShortcut: {
    minWidth: 58,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    paddingHorizontal: 12,
  },
  bagIcon: { width: 16, height: 17, alignItems: 'center', justifyContent: 'center' },
  bagHandle: {
    width: 7,
    height: 5,
    borderWidth: 1.5,
    borderBottomWidth: 0,
    borderTopLeftRadius: 3.5,
    borderTopRightRadius: 3.5,
    marginBottom: -1,
  },
  bagBody: { width: 14, height: 11, borderWidth: 1.5, borderRadius: 2 },
  cartShortcutCount: { color: theme.green, fontWeight: '700', fontSize: 14, marginLeft: 7 },
  heading: { marginBottom: 18 },
  kicker: {
    color: theme.green,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
    marginBottom: 6,
  },
  headingTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 30, lineHeight: 35, letterSpacing: -0.6 },
  headingTitleCompact: { fontSize: 26, lineHeight: 31 },
  body: { color: theme.muted, fontSize: 14, lineHeight: 21, marginTop: 8 },
  actionButton: {
    minHeight: 50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.green,
    borderRadius: 12,
    paddingHorizontal: 18,
  },
  actionButtonSecondary: {
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
  },
  actionButtonText: { color: theme.white, fontSize: 14, fontWeight: '700' },
  actionButtonTextSecondary: { color: theme.ink },
  buttonDisabled: { opacity: 0.45 },
  field: { marginBottom: 14 },
  fieldLabel: { color: theme.ink, fontSize: 13, fontWeight: '600', marginBottom: 6 },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 10,
    backgroundColor: theme.white,
    color: theme.ink,
    paddingHorizontal: 13,
    fontSize: 15,
  },
  inputDisabled: { backgroundColor: theme.paper, color: theme.muted },
  multiline: { minHeight: 96, textAlignVertical: 'top', paddingTop: 12, paddingBottom: 12 },
  fieldError: { color: theme.danger, fontSize: 12, marginTop: 5 },
  notice: {
    backgroundColor: '#FFF0E8',
    borderWidth: 1,
    borderColor: '#F3D2C1',
    borderRadius: 12,
    padding: 13,
    marginBottom: 10,
  },
  noticeText: { color: theme.danger, fontSize: 13, lineHeight: 19 },
  noticeActions: { flexDirection: 'row', gap: 18, marginTop: 6 },
  noticeActionButton: { minHeight: 36, justifyContent: 'center' },
  noticeActionText: { color: theme.green, fontSize: 13, fontWeight: '700' },
  noticeDismiss: { color: theme.danger, fontSize: 13, fontWeight: '700' },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'flex-start' },
  productCard: {
    position: 'relative',
    backgroundColor: theme.white,
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 14,
    padding: 8,
    marginBottom: 2,
    flexShrink: 0,
  },
  productImageBox: {
    width: '100%',
    aspectRatio: 0.92,
    borderRadius: 10,
    backgroundColor: theme.paper,
    overflow: 'hidden',
    marginBottom: 9,
  },
  productImage: { width: '100%', height: '100%' },
  productBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    right: 44,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: 20,
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  productBadgeText: { color: theme.green, fontSize: 10, fontWeight: '700' },
  productCategory: { color: theme.muted, fontSize: 10, fontWeight: '700', letterSpacing: 0.6 },
  productName: { color: theme.ink, fontFamily: serifFont, fontSize: 14, lineHeight: 19, marginTop: 3, minHeight: 38 },
  productRating: { color: theme.muted, fontSize: 11, marginTop: 3 },
  ratingStar: { color: theme.orange, fontSize: 12 },
  productAvailability: { color: theme.green, fontSize: 11, fontWeight: '600', marginTop: 4 },
  soldOutText: { color: theme.danger },
  productCardFooter: { marginTop: 'auto', paddingTop: 6 },
  productActions: { minHeight: 40, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  compareProduct: { alignSelf: 'flex-start', minHeight: 34, justifyContent: 'center', paddingHorizontal: 2 },
  compareProductText: { color: theme.green, fontSize: 12, fontWeight: '700' },
  compareBanner: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    backgroundColor: theme.paleGreen,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  compareBannerText: { color: theme.ink, fontSize: 13, fontWeight: '600' },
  compareBannerButton: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 4 },
  compareBannerButtonText: { color: theme.green, fontSize: 13, fontWeight: '700' },
  productPrice: { color: theme.ink, fontSize: 15, fontWeight: '700' },
  productSave: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  heart: { color: theme.ink, fontSize: 19, lineHeight: 22 },
  heartSaved: { color: theme.orange },
  productAdd: {
    minWidth: 38,
    minHeight: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.paleGreen,
  },
  productAddText: { color: theme.green, fontSize: 20, lineHeight: 23 },
  productFeedback: { color: theme.green, fontSize: 11, fontWeight: '600', marginTop: 2 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 22, paddingVertical: 50 },
  emptyIcon: { color: theme.green, fontSize: 38, marginBottom: 12 },
  emptyTitle: { color: theme.ink, fontFamily: serifFont, fontSize: 22, textAlign: 'center' },
  emptyDescription: { color: theme.muted, fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 8 },
  emptyAction: { marginTop: 18, alignItems: 'center', width: '100%' },
});
