import { Link } from 'expo-router';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { EmptyState, Heading, PageHeader, ProductGrid, Screen } from '../../components/store-ui';
import { usePreferences } from '../../store/preferences-context';
import { useCatalog, useWishlist } from '../../store/store-context';

export default function WishlistScreen() {
  const { wishlist } = useWishlist();
  const { products } = useCatalog();
  const { colors, formatPrice } = usePreferences();
  const savedProducts = products.filter((product) => wishlist.includes(product.id));

  const shareWishlist = async () => {
    if (!savedProducts.length) return;
    const lines = savedProducts
      .map((item) => `• ${item.name} (${formatPrice(item.price)}) — goodkind://product/${item.id}`)
      .join('\n');
    try {
      await Share.share({
        message: `My Goodkind wishlist:\n${lines}`,
      });
    } catch {
      // Ignore cancelled share dialog.
    }
  };

  return (
    <Screen edges={['top', 'left', 'right']}>
      <PageHeader subtitle="All the things you’ve got your eye on." />
      <View style={styles.headerRow}>
        <Heading kicker="SAVED FOR A LITTLE LATER" title="Your wishlist." style={styles.heading} />
        {savedProducts.length ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Share wishlist"
            onPress={() => void shareWishlist()}
            style={styles.shareBtn}
          >
            <Text style={[styles.shareText, { color: colors.green }]}>Share ↗</Text>
          </Pressable>
        ) : null}
      </View>
      {savedProducts.length ? (
        <ProductGrid items={savedProducts} />
      ) : (
        <EmptyState
          icon="♡"
          title="Nothing saved just yet."
          description="Tap the little heart on anything you’d like to keep close."
          action={
            <Link href="/shop" style={{ color: colors.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 }}>
              Explore the collection →
            </Link>
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  heading: { flex: 1, paddingRight: 10 },
  shareBtn: { minHeight: 40, justifyContent: 'center', paddingTop: 14 },
  shareText: { fontSize: 13.5, fontWeight: '700' },
});
