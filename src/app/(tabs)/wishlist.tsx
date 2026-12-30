import { Link } from 'expo-router';
import { EmptyState, Heading, PageHeader, ProductGrid, Screen, theme } from '../../components/store-ui';
import { useStore } from '../../store/store-context';

export default function WishlistScreen() {
  const { wishlist, products } = useStore();
  const savedProducts = products.filter((product) => wishlist.includes(product.id));

  return (
    <Screen edges={['top', 'left', 'right']}>
      <PageHeader subtitle="All the things you’ve got your eye on." />
      <Heading kicker="SAVED FOR A LITTLE LATER" title="Your wishlist." />
      {savedProducts.length ? (
        <ProductGrid items={savedProducts} />
      ) : (
        <EmptyState
          icon="♡"
          title="Nothing saved just yet."
          description="Tap the little heart on anything you’d like to keep close."
          action={
            <Link href="/shop" style={{ color: theme.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 }}>
              Explore the collection →
            </Link>
          }
        />
      )}
    </Screen>
  );
}
