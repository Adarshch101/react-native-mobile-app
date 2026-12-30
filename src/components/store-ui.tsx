import { Link } from 'expo-router';
import type { ReactNode } from 'react';
import { memo, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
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
import { formatMoney, type Product } from '../data/products';
import { useStore } from '../store/store-context';
import { CachedImage } from './cached-image';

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
}: {
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  keyboardAware?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
}) {
  const { width } = useWindowDimensions();
  const sidePadding = width >= 900 ? 32 : 16;

  if (!scroll) {
    return (
      <SafeAreaView edges={edges} style={styles.screen}>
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
    >
      {children}
    </ScrollView>
  );

  return (
    <SafeAreaView edges={edges} style={styles.screen}>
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

export function PageHeader({
  title = 'goodkind',
  subtitle,
}: {
  title?: string;
  subtitle?: string;
}) {
  const { cartCount } = useStore();
  return (
    <View style={styles.pageHeader}>
      <View style={styles.pageHeaderCopy}>
        <Text style={styles.brand}>{title}<Text style={styles.brandDot}>.</Text></Text>
        {subtitle ? <Text style={styles.pageSubtitle} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      <Link href="/cart" asChild>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`}
          style={styles.cartShortcut}
        >
          <BagGlyph color={theme.green} />
          <Text style={styles.cartShortcutCount}>{cartCount}</Text>
        </Pressable>
      </Link>
    </View>
  );
}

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
  return (
    <View style={[styles.heading, style]}>
      {kicker ? <Text style={styles.kicker}>{kicker}</Text> : null}
      <Text style={[styles.headingTitle, width < 380 && styles.headingTitleCompact]}>{title}</Text>
      {description ? <Text style={styles.body}>{description}</Text> : null}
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
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.actionButton,
        secondary && styles.actionButtonSecondary,
        disabled && styles.buttonDisabled,
      ]}
    >
      <Text style={[styles.actionButtonText, secondary && styles.actionButtonTextSecondary]}>
        {title}
      </Text>
    </Pressable>
  );
}

export function TextField({
  label,
  error,
  ...props
}: TextInputProps & { label: string; error?: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        {...props}
        accessibilityLabel={props.accessibilityLabel ?? label}
        accessibilityHint={props.accessibilityHint ?? error}
        placeholderTextColor="#9A9D96"
        style={[
          styles.input,
          props.editable === false && styles.inputDisabled,
          props.multiline && styles.multiline,
          props.style,
        ]}
      />
      {error ? <Text style={styles.fieldError}>{error}</Text> : null}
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
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>{message}</Text>
      <View style={styles.noticeActions}>
        {actionTitle && onAction ? (
          <Pressable accessibilityRole="button" onPress={onAction} style={styles.noticeActionButton}>
            <Text style={styles.noticeActionText}>{actionTitle}</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" onPress={onDismiss} style={styles.noticeActionButton}>
          <Text style={styles.noticeDismiss}>Dismiss</Text>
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
}: {
  product: Product;
  saved: boolean;
  compared: boolean;
  toggleSaved: (productId: string) => void;
  toggleCompare: (productId: string) => void;
  addProduct: (productId: string, color?: string) => void;
}) {
  const { width } = useWindowDimensions();
  const { cardWidth } = getGridMetrics(width);
  const [feedback, setFeedback] = useState('');
  const [feedbackKey, setFeedbackKey] = useState(0);
  useEffect(() => {
    if (!feedback) return;
    const timeout = setTimeout(() => setFeedback(''), 1800);
    return () => clearTimeout(timeout);
  }, [feedback, feedbackKey]);

  return (
    <View style={[styles.productCard, { width: cardWidth }]}>
      <Link href={{ pathname: '/product/[id]', params: { id: product.id } }} asChild>
        <Pressable accessibilityRole="button" accessibilityLabel={`View details for ${product.name}`}>
          <View style={styles.productImageBox}>
            <CachedImage
              uri={product.image}
              label={product.name}
              style={styles.productImage}
              imageWidth={Math.round(cardWidth * 2)}
            />
            {product.badge ? (
              <View style={styles.productBadge}>
                <Text style={styles.productBadgeText} numberOfLines={1}>{product.badge}</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.productCategory} numberOfLines={1}>{product.category.toUpperCase()}</Text>
          <Text style={styles.productName} numberOfLines={2}>{product.name}</Text>
          {product.reviewCount ? (
            <Text style={styles.productRating} numberOfLines={1}>
              <Text style={styles.ratingStar}>★</Text> {product.averageRating?.toFixed(1)} · {product.reviewCount} {product.reviewCount === 1 ? 'review' : 'reviews'}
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
          toggleSaved(product.id);
          setFeedback(saved ? 'Removed from saved items.' : 'Saved for later.');
          setFeedbackKey((key) => key + 1);
        }}
        style={styles.productSave}
      >
        <Text style={[styles.heart, saved && styles.heartSaved]}>{saved ? '♥' : '♡'}</Text>
      </Pressable>
      {product.stockQuantity !== undefined && product.stockQuantity !== null ? (
        <Text style={[styles.productAvailability, product.stockQuantity === 0 && styles.soldOutText]}>
          {product.stockQuantity === 0 ? 'Out of stock' : 'In stock'}
        </Text>
      ) : null}
      <View style={styles.productCardFooter}>
        <View style={styles.productActions}>
          <Text style={styles.productPrice}>{formatMoney(product.price)}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={product.stockQuantity === 0
              ? `${product.name} is out of stock`
              : `Add ${product.name}, ${product.colors[0] ?? 'Default'} finish, to cart`}
            accessibilityState={{ disabled: product.stockQuantity === 0 }}
            disabled={product.stockQuantity === 0}
            hitSlop={4}
            onPress={() => {
              addProduct(product.id, product.colors[0] ?? 'Default');
              setFeedback('Added to your cart.');
              setFeedbackKey((key) => key + 1);
            }}
            style={[styles.productAdd, product.stockQuantity === 0 && styles.buttonDisabled]}
          >
            <Text style={styles.productAddText}>{product.stockQuantity === 0 ? '–' : '＋'}</Text>
          </Pressable>
        </View>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityLabel={`${compared ? 'Remove' : 'Add'} ${product.name} ${compared ? 'from' : 'to'} comparison`}
          accessibilityState={{ checked: compared }}
          onPress={() => toggleCompare(product.id)}
          style={styles.compareProduct}
        >
          <Text style={styles.compareProductText}>{compared ? '✓ Comparing' : '+ Compare'}</Text>
        </Pressable>
        {feedback ? (
          <Text accessibilityLiveRegion="polite" style={styles.productFeedback}>{feedback}</Text>
        ) : null}
      </View>
    </View>
  );
});

export const ProductGrid = memo(function ProductGrid({ items }: { items: Product[] }) {
  const { wishlist, comparison, toggleSaved, toggleCompare, addProduct } = useStore();
  return (
    <View>
      {comparison.length ? (
        <View style={styles.compareBanner}>
          <Text style={styles.compareBannerText}>{comparison.length} of 3 products selected</Text>
          <Link href="/compare" asChild>
            <Pressable accessibilityRole="button" style={styles.compareBannerButton}>
              <Text style={styles.compareBannerButtonText}>Compare now →</Text>
            </Pressable>
          </Link>
        </View>
      ) : null}
      <View style={styles.productGrid}>
        {items.map((product) => (
          <ProductCard
            key={product.id}
            product={product}
            saved={wishlist.includes(product.id)}
            compared={comparison.includes(product.id)}
            toggleSaved={toggleSaved}
            toggleCompare={toggleCompare}
            addProduct={addProduct}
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
  return (
    <View style={styles.empty}>
      <Text style={styles.emptyIcon}>{icon}</Text>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyDescription}>{description}</Text>
      {action ? <View style={styles.emptyAction}>{action}</View> : null}
    </View>
  );
}

export function formatDate(value: string) {
  return new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' }).format(new Date(value));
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
