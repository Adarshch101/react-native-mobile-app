import { Link, router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ActionButton, Heading, PageHeader, Screen, TextField, serifFont } from '../components/store-ui';
import { useToast } from '../components/toast';
import { errorMessage } from '../lib/error-message';
import { getDeliveryRange, updateDeliveryRange, type DeliveryRange } from '../services/addresses-api';
import {
  archiveProduct,
  createProduct,
  listVariantInventory,
  searchProducts,
  setProductVariantInventory,
  updateProduct,
} from '../services/products-api';
import {
  listAdminOrderRequests,
  listOrders,
  reviewOrderRequest,
  updateOrderStatus,
  updateOrderTracking,
  type AdminOrderRequest,
} from '../services/orders-api';
import {
  deleteProductReview,
  listAllReviewsForAdmin,
  type AdminReviewItem,
} from '../services/reviews-api';
import { useAuth } from '../auth/auth-context';
import { usePreferences } from '../store/preferences-context';
import { useStore } from '../store/store-context';
import type { Order } from '../store/commerce';

type InventoryDraft = { color: string; quantity: string };
type OrderFilter = 'All' | Order['status'];

const ADMIN_PRODUCTS_PAGE_SIZE = 24;
const ADMIN_ORDERS_PAGE_SIZE = 25;
const ORDER_FILTERS: OrderFilter[] = ['All', 'Confirmed', 'Preparing', 'On the way', 'Delivered', 'Cancelled'];

const STATUS_LABEL: Record<'processing' | 'shipped' | 'delivered' | 'cancelled', Order['status']> = {
  processing: 'Preparing',
  shipped: 'On the way',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

export default function AdminScreen() {
  const { user } = useAuth();
  const { colors, formatPrice } = usePreferences();
  const { refreshCatalog } = useStore();
  const { showToast } = useToast();
  const isAdmin = Array.isArray(user?.app_metadata.roles) && user.app_metadata.roles.includes('admin');
  const [products, setProducts] = useState<Awaited<ReturnType<typeof searchProducts>>['products']>([]);
  const [productsHasMore, setProductsHasMore] = useState(false);
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, InventoryDraft[]>>({});
  const [requests, setRequests] = useState<AdminOrderRequest[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersHasMore, setOrdersHasMore] = useState(false);
  const [loadingMoreOrders, setLoadingMoreOrders] = useState(false);
  const [orderFilter, setOrderFilter] = useState<OrderFilter>('All');
  const [reviews, setReviews] = useState<AdminReviewItem[]>([]);
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, { carrier: string; number: string; url: string }>>({});
  const [deliveryRange, setDeliveryRange] = useState<DeliveryRange>(null);
  const [minimumDays, setMinimumDays] = useState('');
  const [maximumDays, setMaximumDays] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});

  // Product CRUD form state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [prodId, setProdId] = useState('');
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodBadge, setProdBadge] = useState('');
  const [prodImage, setProdImage] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodMaterials, setProdMaterials] = useState('');
  const [prodColors, setProdColors] = useState('');

  const reload = useCallback(async () => {
    try {
      const [productPage, loadedRequests, loadedOrders, range, loadedReviews] = await Promise.all([
        searchProducts({ limit: ADMIN_PRODUCTS_PAGE_SIZE, offset: 0 }),
        listAdminOrderRequests(),
        listOrders(ADMIN_ORDERS_PAGE_SIZE, 0),
        getDeliveryRange(),
        listAllReviewsForAdmin().catch(() => [] as AdminReviewItem[]),
      ]);
      const loadedProducts = productPage.products;
      const loadedInventory = await listVariantInventory(loadedProducts.map((product) => product.id));
      setReviews(loadedReviews);
      setProducts(loadedProducts);
      setProductsHasMore(productPage.hasMore);
      setOrders(loadedOrders);
      setOrdersHasMore(loadedOrders.length === ADMIN_ORDERS_PAGE_SIZE);
      setDrafts(Object.fromEntries(loadedProducts.map((product) => [
        product.id,
        loadedInventory
          .filter((variant) => variant.productId === product.id)
          .map((variant) => ({
            color: variant.color,
            quantity: variant.stockQuantity?.toString() ?? '',
          })),
      ])));
      setRequests(loadedRequests);
      setDeliveryRange(range);
      setMinimumDays(range?.minimum.toString() ?? '');
      setMaximumDays(range?.maximum.toString() ?? '');
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load store administration data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadMoreProducts = async () => {
    if (loadingMoreProducts || !productsHasMore) return;
    setLoadingMoreProducts(true);
    setError('');
    try {
      const page = await searchProducts({
        limit: ADMIN_PRODUCTS_PAGE_SIZE,
        offset: products.length,
      });
      const added = page.products;
      const addedInventory = await listVariantInventory(added.map((product) => product.id));
      setProducts((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...added.filter((item) => !seen.has(item.id))];
      });
      setDrafts((current) => ({
        ...current,
        ...Object.fromEntries(added.map((product) => [
          product.id,
          addedInventory
            .filter((variant) => variant.productId === product.id)
            .map((variant) => ({
              color: variant.color,
              quantity: variant.stockQuantity?.toString() ?? '',
            })),
        ])),
      }));
      setProductsHasMore(page.hasMore);
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load more products.'));
    } finally {
      setLoadingMoreProducts(false);
    }
  };

  const loadMoreOrders = async () => {
    if (loadingMoreOrders || !ordersHasMore) return;
    setLoadingMoreOrders(true);
    setError('');
    try {
      const next = await listOrders(ADMIN_ORDERS_PAGE_SIZE, orders.length);
      setOrders((current) => {
        const seen = new Set(current.map((item) => item.id));
        return [...current, ...next.filter((item) => !seen.has(item.id))];
      });
      setOrdersHasMore(next.length === ADMIN_ORDERS_PAGE_SIZE);
    } catch (loadError) {
      setError(errorMessage(loadError, 'Could not load more orders.'));
    } finally {
      setLoadingMoreOrders(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) return reload();
      return undefined;
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, reload, user?.id]);

  const pendingRequestsCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests],
  );
  const lowStockCount = useMemo(
    () =>
      Object.values(drafts)
        .flat()
        .filter((d) => d.quantity !== '' && Number(d.quantity) <= 5).length,
    [drafts],
  );
  const totalRevenue = useMemo(
    () =>
      orders
        .filter((o) => o.status !== 'Cancelled')
        .reduce((sum, o) => sum + Math.max(0, o.subtotal - o.discountAmount - (o.promoDiscountAmount ?? 0)), 0),
    [orders],
  );
  const filteredOrders = useMemo(
    () => (orderFilter === 'All' ? orders : orders.filter((o) => o.status === orderFilter)),
    [orderFilter, orders],
  );

  const openCreateProduct = () => {
    setEditingProductId(null);
    setProdId('');
    setProdName('');
    setProdCategory('');
    setProdPrice('');
    setProdBadge('');
    setProdImage('');
    setProdDescription('');
    setProdMaterials('');
    setProdColors('Natural');
    setError('');
    setProductFormOpen(true);
  };

  const openEditProduct = (product: (typeof products)[number]) => {
    setEditingProductId(product.id);
    setProdId(product.id);
    setProdName(product.name);
    setProdCategory(product.category);
    setProdPrice(String(product.price));
    setProdBadge(product.badge ?? '');
    setProdImage(product.image);
    setProdDescription(product.description);
    setProdMaterials(product.materials);
    setProdColors(product.colors.join(', '));
    setError('');
    setProductFormOpen(true);
  };

  const handleSaveProduct = async () => {
    const parsedPrice = Number(prodPrice);
    if (!prodName.trim() || !prodCategory.trim() || !Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setError('Enter a valid name, category, and nonnegative price.');
      return;
    }
    if (prodImage.trim() && !/^https?:\/\//i.test(prodImage.trim())) {
      setError('Image URL must start with http:// or https://.');
      return;
    }
    const colorsList = prodColors.split(',').map((c) => c.trim()).filter(Boolean);
    setBusyKey('product-form');
    setError('');
    setMessage('');
    try {
      if (editingProductId) {
        const updated = await updateProduct(editingProductId, {
          name: prodName.trim(),
          category: prodCategory.trim(),
          price: parsedPrice,
          badge: prodBadge.trim() || undefined,
          image: prodImage.trim() || undefined,
          description: prodDescription.trim(),
          materials: prodMaterials.trim(),
          colors: colorsList.length ? colorsList : ['Default'],
        });
        setProducts((current) => current.map((p) => (p.id === updated.id ? updated : p)));
        setDrafts((current) => {
          const existing = new Map((current[updated.id] ?? []).map((entry) => [entry.color, entry.quantity]));
          return {
            ...current,
            [updated.id]: updated.colors.map((color) => ({
              color,
              quantity: existing.get(color) ?? '',
            })),
          };
        });
        showToast('Product updated.');
      } else {
        const slug = prodId.trim() || prodName.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        if (!slug || !prodImage.trim()) {
          setError('Provide a product ID/name and an image URL.');
          return;
        }
        const created = await createProduct({
          id: slug,
          name: prodName.trim(),
          category: prodCategory.trim(),
          price: parsedPrice,
          badge: prodBadge.trim() || undefined,
          image: prodImage.trim(),
          description: prodDescription.trim() || 'Thoughtful everyday essential.',
          materials: prodMaterials.trim() || 'Responsibly sourced materials.',
          colors: colorsList.length ? colorsList : ['Default'],
        });
        setProducts((current) => [created, ...current]);
        setDrafts((current) => ({
          ...current,
          [created.id]: created.colors.map((color) => ({ color, quantity: '' })),
        }));
        showToast('Product created.');
      }
      setProductFormOpen(false);
      await refreshCatalog();
    } catch (saveError) {
      setError(errorMessage(saveError, 'Could not save this product.'));
    } finally {
      setBusyKey('');
    }
  };

  const confirmArchiveProduct = (productId: string, name: string) => {
    Alert.alert('Archive product?', `Remove "${name}" from the active storefront.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Archive',
        style: 'destructive',
        onPress: () => {
          setBusyKey(`archive:${productId}`);
          archiveProduct(productId)
            .then(async () => {
              setProducts((current) => current.filter((p) => p.id !== productId));
              await refreshCatalog();
              showToast('Product archived.');
            })
            .catch((err: unknown) => setError(errorMessage(err, 'Could not archive product.')))
            .finally(() => setBusyKey(''));
        },
      },
    ]);
  };

  const updateDraft = (productId: string, color: string, quantity: string) => {
    setDrafts((current) => ({
      ...current,
      [productId]: (current[productId] ?? []).map((variant) =>
        variant.color === color ? { ...variant, quantity } : variant,
      ),
    }));
  };

  const saveInventory = async (productId: string) => {
    const variants = drafts[productId] ?? [];
    if (!variants.length || variants.some((variant) =>
      !/^(0|[1-9]\d*)$/.test(variant.quantity) ||
      Number(variant.quantity) > 2147483647,
    )) {
      setError('Enter a whole-number stock count for every color before saving.');
      return;
    }
    setBusyKey(`inventory:${productId}`);
    setError('');
    setMessage('');
    try {
      await setProductVariantInventory(productId, variants.map((variant) => ({
        color: variant.color,
        stockQuantity: Number(variant.quantity),
      })));
      setMessage('Variant inventory saved.');
      await refreshCatalog();
    } catch (saveError) {
      setError(errorMessage(saveError, 'Could not update variant inventory.'));
    } finally {
      setBusyKey('');
    }
  };

  const saveDeliveryEstimate = async () => {
    const min = minimumDays.trim() === '' ? null : Number(minimumDays);
    const max = maximumDays.trim() === '' ? null : Number(maximumDays);
    if ((min === null) !== (max === null) ||
      (min !== null && (!Number.isInteger(min) || min < 0 || min > 365)) ||
      (max !== null && (!Number.isInteger(max) || max < 0 || max > 365)) ||
      (min !== null && max !== null && min > max)) {
      setError('Enter both delivery bounds as whole days from 0 to 365, or clear both.');
      return;
    }
    setBusyKey('delivery');
    setError('');
    setMessage('');
    try {
      await updateDeliveryRange(min, max);
      setDeliveryRange(min === null || max === null ? null : { minimum: min, maximum: max });
      setMessage('Delivery estimate settings saved.');
    } catch (saveError) {
      setError(errorMessage(saveError, 'Could not save the delivery estimate.'));
    } finally {
      setBusyKey('');
    }
  };

  const handleReview = (request: AdminOrderRequest, decision: 'approved' | 'rejected') => {
    const run = async () => {
      setBusyKey(`request:${request.id}`);
      setError('');
      setMessage('');
      try {
        await reviewOrderRequest(request.id, decision, adminNotes[request.id] ?? '');
        setRequests((current) => current.map((item) =>
          item.id === request.id
            ? { ...item, status: decision, adminNote: adminNotes[request.id]?.trim() || null }
            : item,
        ));
        if (decision === 'approved' && request.type === 'cancellation') {
          setOrders((current) =>
            current.map((order) =>
              order.id === request.orderId ? { ...order, status: 'Cancelled' } : order,
            ),
          );
        }
        setMessage(`Order request ${decision}.`);
      } catch (reviewError) {
        setError(errorMessage(reviewError, 'Could not review this order request.'));
      } finally {
        setBusyKey('');
      }
    };
    Alert.alert(
      `${decision === 'approved' ? 'Approve' : 'Reject'} ${request.type} request?`,
      `Order ${request.orderId}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: decision === 'approved' ? 'Approve' : 'Reject',
          style: decision === 'approved' && request.type === 'cancellation' ? 'destructive' : 'default',
          onPress: () => void run(),
        },
      ],
    );
  };

  const handleStatusUpdate = (
    orderId: string,
    status: 'processing' | 'shipped' | 'delivered' | 'cancelled',
  ) => {
    const run = async () => {
      setBusyKey(`order:${orderId}`);
      setError('');
      setMessage('');
      try {
        await updateOrderStatus(orderId, status);
        setOrders((current) =>
          current.map((order) =>
            order.id === orderId ? { ...order, status: STATUS_LABEL[status] } : order,
          ),
        );
        setMessage('Order status updated.');
      } catch (statusError) {
        setError(errorMessage(statusError, 'Could not update this order status.'));
      } finally {
        setBusyKey('');
      }
    };
    if (status === 'cancelled') {
      Alert.alert(
        'Cancel this order?',
        `Cancelling order ${orderId} restores stock and refunds redeemed points.`,
        [
          { text: 'Keep order', style: 'cancel' },
          { text: 'Cancel order', style: 'destructive', onPress: () => void run() },
        ],
      );
      return;
    }
    void run();
  };

  const handleSaveTracking = async (orderId: string) => {
    const draft = trackingDrafts[orderId];
    if (!draft) return;
    setBusyKey(`tracking:${orderId}`);
    setError('');
    try {
      await updateOrderTracking(orderId, {
        carrierName: draft.carrier,
        trackingNumber: draft.number,
        trackingUrl: draft.url,
      });
      setOrders((current) =>
        current.map((order) =>
          order.id === orderId
            ? {
                ...order,
                carrierName: draft.carrier.trim() || null,
                trackingNumber: draft.number.trim() || null,
                trackingUrl: draft.url.trim() || null,
              }
            : order,
        ),
      );
      showToast('Tracking saved.');
    } catch (err) {
      setError(errorMessage(err, 'Could not save tracking info.'));
    } finally {
      setBusyKey('');
    }
  };

  const confirmDeleteReview = (review: AdminReviewItem) => {
    Alert.alert('Delete review?', `Remove review by ${review.authorName}.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          setBusyKey(`review:${review.id}`);
          deleteProductReview(review.id, review.productId)
            .then(() => {
              setReviews((current) => current.filter((item) => item.id !== review.id));
              showToast('Review deleted.');
            })
            .catch((err: unknown) => setError(errorMessage(err, 'Could not delete review.')))
            .finally(() => setBusyKey(''));
        },
      },
    ]);
  };

  const nextStatuses: Record<Order['status'], { label: string; status: 'processing' | 'shipped' | 'delivered' | 'cancelled' }[]> = {
    Confirmed: [
      { label: 'Mark preparing', status: 'processing' },
      { label: 'Cancel order', status: 'cancelled' },
    ],
    Preparing: [
      { label: 'Mark shipped', status: 'shipped' },
      { label: 'Cancel order', status: 'cancelled' },
    ],
    'On the way': [{ label: 'Mark delivered', status: 'delivered' }],
    Delivered: [],
    Cancelled: [],
  };

  if (!user) {
    return (
      <Screen>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <Text style={[styles.backText, { color: colors.green }]}>←  Back</Text>
        </Pressable>
        <PageHeader subtitle="Store management" />
        <Heading kicker="ADMIN" title="Sign in to continue." />
        <Link href="/account" style={[styles.link, { color: colors.green }]}>Go to account →</Link>
      </Screen>
    );
  }

  if (!isAdmin) {
    return (
      <Screen>
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
          <Text style={[styles.backText, { color: colors.green }]}>←  Back</Text>
        </Pressable>
        <PageHeader subtitle="Store management" />
        <Heading kicker="ADMIN" title="Administrator access required." />
        <Text style={[styles.help, { color: colors.muted }]}>This account does not have the trusted admin role.</Text>
      </Screen>
    );
  }

  return (
    <Screen keyboardAware refreshing={loading} onRefresh={() => { setLoading(true); void reload(); }}>
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back}>
        <Text style={[styles.backText, { color: colors.green }]}>←  Back</Text>
      </Pressable>
      <PageHeader subtitle="Catalog, inventory, delivery settings, and orders." />
      <Heading kicker="STORE MANAGEMENT" title="Admin tools." />
      {error ? <Text accessibilityRole="alert" style={[styles.error, { color: colors.danger, backgroundColor: colors.dangerBg }]}>{error}</Text> : null}
      {message ? <Text style={[styles.success, { color: colors.green }]}>{message}</Text> : null}

      {loading ? (
        <Text style={[styles.help, { color: colors.muted }]}>Loading store settings…</Text>
      ) : (
        <>
          <View style={styles.kpiRow}>
            <View style={[styles.kpiCard, { backgroundColor: colors.white, borderColor: colors.line }]}>
              <Text style={[styles.kpiValue, { color: colors.green }]}>{formatPrice(totalRevenue)}</Text>
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>Sales</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: colors.white, borderColor: colors.line }]}>
              <Text style={[styles.kpiValue, { color: colors.green }]}>{orders.length}</Text>
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>Orders</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: colors.white, borderColor: colors.line }]}>
              <Text style={[styles.kpiValue, { color: pendingRequestsCount ? colors.orange : colors.green }]}>
                {pendingRequestsCount}
              </Text>
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>Pending</Text>
            </View>
            <View style={[styles.kpiCard, { backgroundColor: colors.white, borderColor: colors.line }]}>
              <Text style={[styles.kpiValue, { color: lowStockCount ? colors.danger : colors.green }]}>
                {lowStockCount}
              </Text>
              <Text style={[styles.kpiLabel, { color: colors.muted }]}>Low</Text>
            </View>
          </View>

          <View style={[styles.section, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <View style={styles.sectionHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.ink, marginBottom: 0 }]}>Products</Text>
              {!productFormOpen ? (
                <Pressable accessibilityRole="button" onPress={openCreateProduct}>
                  <Text style={[styles.link, { color: colors.green }]}>＋ Add product</Text>
                </Pressable>
              ) : null}
            </View>

            {productFormOpen ? (
              <View style={[styles.productForm, { borderColor: colors.line }]}>
                {!editingProductId ? (
                  <TextField label="Product ID (optional slug)" value={prodId} onChangeText={setProdId} autoCapitalize="none" />
                ) : null}
                <TextField label="Name" value={prodName} onChangeText={setProdName} />
                <TextField label="Category" value={prodCategory} onChangeText={setProdCategory} />
                <TextField label="Price (USD)" value={prodPrice} onChangeText={setProdPrice} keyboardType="decimal-pad" />
                <TextField label="Badge (optional)" value={prodBadge} onChangeText={setProdBadge} />
                <TextField label="Image URL" value={prodImage} onChangeText={setProdImage} autoCapitalize="none" />
                <TextField label="Colors (comma-separated)" value={prodColors} onChangeText={setProdColors} />
                <TextField label="Materials" value={prodMaterials} onChangeText={setProdMaterials} />
                <TextField label="Description" value={prodDescription} onChangeText={setProdDescription} multiline />
                <ActionButton
                  title={busyKey === 'product-form' ? 'Saving…' : editingProductId ? 'Save changes' : 'Create product'}
                  onPress={() => void handleSaveProduct()}
                  disabled={Boolean(busyKey)}
                />
                <View style={styles.spacer} />
                <ActionButton title="Cancel" onPress={() => setProductFormOpen(false)} secondary disabled={Boolean(busyKey)} />
              </View>
            ) : null}

            {products.map((product) => (
              <View key={product.id} style={[styles.product, { borderTopColor: colors.line }]}>
                <View style={styles.sectionHeaderRow}>
                  <View style={styles.flexCopy}>
                    <Text style={[styles.productName, { color: colors.ink }]}>{product.name}</Text>
                    <Text style={[styles.help, { color: colors.muted }]}>
                      {product.category} · {formatPrice(product.price)}
                    </Text>
                  </View>
                  <View style={styles.inlineActions}>
                    <Pressable accessibilityRole="button" onPress={() => openEditProduct(product)}>
                      <Text style={[styles.actionLink, { color: colors.green }]}>Edit</Text>
                    </Pressable>
                    <Pressable accessibilityRole="button" onPress={() => confirmArchiveProduct(product.id, product.name)}>
                      <Text style={[styles.actionLink, { color: colors.danger }]}>Archive</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
            ))}
            {productsHasMore ? (
              <View style={styles.spacer}>
                <ActionButton
                  title={loadingMoreProducts ? 'Loading more…' : 'Load more products'}
                  onPress={() => void loadMoreProducts()}
                  disabled={loadingMoreProducts}
                  secondary
                />
              </View>
            ) : null}
          </View>

          <View style={[styles.section, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Delivery estimate</Text>
            <Text style={[styles.help, { color: colors.muted }]}>
              Store-wide estimate (not live carrier tracking). Leave both blank to hide at checkout.
            </Text>
            <View style={styles.days}>
              <View style={styles.dayField}>
                <TextField label="Min days" value={minimumDays} onChangeText={setMinimumDays} keyboardType="numeric" />
              </View>
              <View style={styles.dayField}>
                <TextField label="Max days" value={maximumDays} onChangeText={setMaximumDays} keyboardType="numeric" />
              </View>
            </View>
            <ActionButton
              title={busyKey === 'delivery' ? 'Saving…' : deliveryRange ? 'Save delivery estimate' : 'Configure delivery estimate'}
              onPress={() => void saveDeliveryEstimate()}
              disabled={Boolean(busyKey)}
            />
          </View>

          <View style={[styles.section, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Color inventory</Text>
            {products.map((product) => (
              <View key={product.id} style={[styles.product, { borderTopColor: colors.line }]}>
                <Text style={[styles.productName, { color: colors.ink }]}>{product.name}</Text>
                {(drafts[product.id] ?? []).map((variant) => (
                  <TextField
                    key={variant.color}
                    label={`${variant.color} stock`}
                    value={variant.quantity}
                    onChangeText={(value) => updateDraft(product.id, variant.color, value)}
                    keyboardType="numeric"
                  />
                ))}
                <ActionButton
                  title={busyKey === `inventory:${product.id}` ? 'Saving…' : 'Save color inventory'}
                  onPress={() => void saveInventory(product.id)}
                  disabled={Boolean(busyKey) || !(drafts[product.id]?.length)}
                  secondary
                />
              </View>
            ))}
          </View>

          <View style={[styles.section, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Order status</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
              {ORDER_FILTERS.map((filter) => {
                const selected = orderFilter === filter;
                return (
                  <Pressable
                    key={filter}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setOrderFilter(filter)}
                    style={[
                      styles.filterChip,
                      { borderColor: colors.line, backgroundColor: colors.paper },
                      selected && { backgroundColor: colors.green, borderColor: colors.green },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterText,
                        { color: colors.ink },
                        selected && { color: colors.isDark ? '#141714' : '#FFFFFF' },
                      ]}
                    >
                      {filter}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            {!filteredOrders.length ? (
              <Text style={[styles.help, { color: colors.muted }]}>No orders match this filter.</Text>
            ) : null}
            {filteredOrders.map((order) => (
              <View key={order.id} style={[styles.request, { borderTopColor: colors.line }]}>
                <Text style={[styles.requestTitle, { color: colors.ink }]}>{order.status} · {order.id}</Text>
                <Text style={[styles.help, { color: colors.muted }]}>
                  {order.items.reduce((count, item) => count + item.quantity, 0)} items · {order.address.city}, {order.address.region}
                </Text>
                {order.status === 'Preparing' || order.status === 'On the way' ? (
                  <View style={styles.trackingBox}>
                    <TextField
                      label="Carrier"
                      value={trackingDrafts[order.id]?.carrier ?? order.carrierName ?? ''}
                      onChangeText={(value) =>
                        setTrackingDrafts((curr) => ({
                          ...curr,
                          [order.id]: {
                            carrier: value,
                            number: curr[order.id]?.number ?? order.trackingNumber ?? '',
                            url: curr[order.id]?.url ?? order.trackingUrl ?? '',
                          },
                        }))
                      }
                      placeholder="e.g. UPS"
                    />
                    <TextField
                      label="Tracking number"
                      value={trackingDrafts[order.id]?.number ?? order.trackingNumber ?? ''}
                      onChangeText={(value) =>
                        setTrackingDrafts((curr) => ({
                          ...curr,
                          [order.id]: {
                            carrier: curr[order.id]?.carrier ?? order.carrierName ?? '',
                            number: value,
                            url: curr[order.id]?.url ?? order.trackingUrl ?? '',
                          },
                        }))
                      }
                    />
                    <TextField
                      label="Tracking URL (https://)"
                      value={trackingDrafts[order.id]?.url ?? order.trackingUrl ?? ''}
                      onChangeText={(value) =>
                        setTrackingDrafts((curr) => ({
                          ...curr,
                          [order.id]: {
                            carrier: curr[order.id]?.carrier ?? order.carrierName ?? '',
                            number: curr[order.id]?.number ?? order.trackingNumber ?? '',
                            url: value,
                          },
                        }))
                      }
                      autoCapitalize="none"
                    />
                    <ActionButton
                      title={busyKey === `tracking:${order.id}` ? 'Saving…' : 'Save tracking'}
                      onPress={() => void handleSaveTracking(order.id)}
                      disabled={Boolean(busyKey)}
                      secondary
                    />
                  </View>
                ) : null}
                <View style={styles.reviewActions}>
                  {nextStatuses[order.status].map((next) => (
                    <Pressable
                      key={next.status}
                      accessibilityRole="button"
                      onPress={() => handleStatusUpdate(order.id, next.status)}
                      disabled={Boolean(busyKey)}
                      style={[
                        styles.actionBtn,
                        { backgroundColor: next.status === 'cancelled' ? colors.danger : colors.green },
                      ]}
                    >
                      <Text style={styles.actionText}>{next.label}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
            {ordersHasMore ? (
              <View style={styles.spacer}>
                <ActionButton
                  title={loadingMoreOrders ? 'Loading more…' : 'Load more orders'}
                  onPress={() => void loadMoreOrders()}
                  disabled={loadingMoreOrders}
                  secondary
                />
              </View>
            ) : null}
          </View>

          <View style={[styles.section, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Cancellation and return requests</Text>
            {!requests.length ? (
              <Text style={[styles.help, { color: colors.muted }]}>No customer requests have been submitted.</Text>
            ) : null}
            {requests.map((request) => (
              <View key={request.id} style={[styles.request, { borderTopColor: colors.line }]}>
                <Text style={[styles.requestTitle, { color: colors.ink }]}>
                  {request.type === 'cancellation' ? 'Cancellation' : 'Return'} · {request.status}
                </Text>
                <Text style={[styles.help, { color: colors.muted }]}>
                  Order {request.orderId} · {request.orderStatus}
                </Text>
                <Text style={[styles.reason, { color: colors.ink }]}>{request.reason}</Text>
                <TextField
                  label="Note to customer (optional)"
                  value={adminNotes[request.id] ?? request.adminNote ?? ''}
                  onChangeText={(value) => setAdminNotes((current) => ({ ...current, [request.id]: value }))}
                  maxLength={500}
                />
                {request.status === 'pending' ? (
                  <View style={styles.reviewActions}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => handleReview(request, 'approved')}
                      disabled={Boolean(busyKey)}
                      style={[styles.actionBtn, { backgroundColor: colors.green }]}
                    >
                      <Text style={styles.actionText}>Approve</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => handleReview(request, 'rejected')}
                      disabled={Boolean(busyKey)}
                      style={[styles.actionBtn, { backgroundColor: colors.danger }]}
                    >
                      <Text style={styles.actionText}>Reject</Text>
                    </Pressable>
                  </View>
                ) : request.adminNote ? (
                  <Text style={[styles.help, { color: colors.muted }]}>Store note: {request.adminNote}</Text>
                ) : null}
              </View>
            ))}
          </View>
          <View style={[styles.section, { backgroundColor: colors.white, borderColor: colors.line }]}>
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>Review moderation</Text>
            {!reviews.length ? (
              <Text style={[styles.help, { color: colors.muted }]}>No customer reviews found.</Text>
            ) : null}
            {reviews.map((review) => (
              <View key={review.id} style={[styles.request, { borderTopColor: colors.line }]}>
                <Text style={[styles.requestTitle, { color: colors.ink }]}>
                  {'★'.repeat(review.rating)} · {review.authorName}
                </Text>
                <Text style={[styles.help, { color: colors.muted }]}>Product {review.productId}</Text>
                <Text style={[styles.reason, { color: colors.ink }]}>{review.comment}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => confirmDeleteReview(review)}
                  disabled={Boolean(busyKey)}
                >
                  <Text style={[styles.actionLink, { color: colors.danger }]}>Delete review</Text>
                </Pressable>
              </View>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center', marginBottom: 4 },
  backText: { fontSize: 14, fontWeight: '700' },
  link: { fontSize: 14, fontWeight: '700' },
  error: { borderRadius: 10, padding: 12, fontSize: 13, marginBottom: 12 },
  success: { fontSize: 13, fontWeight: '600', marginBottom: 12 },
  kpiRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  kpiCard: { flex: 1, alignItems: 'center', borderWidth: 1, borderRadius: 14, paddingVertical: 14 },
  kpiValue: { fontFamily: serifFont, fontSize: 19 },
  kpiLabel: { fontSize: 11.5, marginTop: 2 },
  trackingBox: { marginTop: 10 },
  section: { borderWidth: 1, borderRadius: 16, padding: 16, marginBottom: 14 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  flexCopy: { flex: 1 },
  inlineActions: { flexDirection: 'row', gap: 14 },
  actionLink: { fontSize: 13, fontWeight: '700', paddingVertical: 4 },
  sectionTitle: { fontFamily: serifFont, fontSize: 20, marginBottom: 10 },
  productForm: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 12, paddingTop: 12, marginBottom: 8 },
  spacer: { height: 8 },
  help: { fontSize: 13, lineHeight: 18, marginBottom: 6 },
  days: { flexDirection: 'row', gap: 10, marginTop: 6 },
  dayField: { flex: 1 },
  product: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 10 },
  productName: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  filterRow: { gap: 8, paddingBottom: 12 },
  filterChip: { minHeight: 34, justifyContent: 'center', borderWidth: 1, borderRadius: 17, paddingHorizontal: 12 },
  filterText: { fontSize: 12, fontWeight: '600' },
  request: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 10 },
  requestTitle: { fontSize: 14, fontWeight: '700', textTransform: 'capitalize', marginBottom: 4 },
  reason: { fontSize: 13.5, lineHeight: 19, marginVertical: 6 },
  reviewActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  actionBtn: { minHeight: 38, justifyContent: 'center', alignItems: 'center', borderRadius: 10, paddingHorizontal: 14 },
  actionText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
});
