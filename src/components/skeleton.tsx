import { useEffect, useState } from 'react';
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { usePreferences } from '../store/preferences-context';

function usePulseOpacity() {
  const [opacity] = useState(() => new Animated.Value(0.55));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.55, duration: 700, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return opacity;
}

function SkeletonBlock({
  opacity,
  style,
}: {
  opacity: Animated.Value;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = usePreferences();
  return (
    <Animated.View
      style={[
        styles.block,
        { backgroundColor: colors.skeletonBase, opacity },
        style,
      ]}
    />
  );
}

export function ProductGridSkeleton({
  cardWidth,
  count = 4,
}: {
  cardWidth: number;
  count?: number;
}) {
  const { colors } = usePreferences();
  const opacity = usePulseOpacity();
  return (
    <View style={styles.grid} accessibilityLabel="Loading products">
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={index}
          style={[
            styles.card,
            {
              width: cardWidth,
              backgroundColor: colors.white,
              borderColor: colors.line,
            },
          ]}
        >
          <SkeletonBlock opacity={opacity} style={styles.image} />
          <SkeletonBlock opacity={opacity} style={styles.kicker} />
          <SkeletonBlock opacity={opacity} style={styles.title} />
          <SkeletonBlock opacity={opacity} style={styles.titleShort} />
          <View style={styles.footer}>
            <SkeletonBlock opacity={opacity} style={styles.price} />
            <SkeletonBlock opacity={opacity} style={styles.button} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function OrderListSkeleton({ count = 3 }: { count?: number }) {
  const { colors } = usePreferences();
  const opacity = usePulseOpacity();
  return (
    <View style={styles.orderList} accessibilityLabel="Loading orders">
      {Array.from({ length: count }).map((_, index) => (
        <View
          key={index}
          style={[
            styles.orderCard,
            { backgroundColor: colors.white, borderColor: colors.line },
          ]}
        >
          <View style={styles.orderTop}>
            <SkeletonBlock opacity={opacity} style={styles.orderId} />
            <SkeletonBlock opacity={opacity} style={styles.badge} />
          </View>
          <SkeletonBlock opacity={opacity} style={styles.orderItems} />
          <View style={styles.orderBottom}>
            <SkeletonBlock opacity={opacity} style={styles.price} />
            <SkeletonBlock opacity={opacity} style={styles.link} />
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  block: { borderRadius: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 8,
  },
  image: { width: '100%', aspectRatio: 0.92, borderRadius: 10, marginBottom: 10 },
  kicker: { width: '42%', height: 10, marginBottom: 6 },
  title: { width: '90%', height: 13, marginBottom: 5 },
  titleShort: { width: '62%', height: 13, marginBottom: 12 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  price: { width: 58, height: 16 },
  button: { width: 34, height: 34, borderRadius: 10 },
  orderList: { gap: 12 },
  orderCard: { borderWidth: 1, borderRadius: 15, padding: 16, gap: 12 },
  orderTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderId: { width: '58%', height: 14 },
  badge: { width: 72, height: 22, borderRadius: 11 },
  orderItems: { width: '85%', height: 12 },
  orderBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  link: { width: 76, height: 12 },
});
