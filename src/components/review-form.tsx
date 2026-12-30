import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ActionButton, TextField } from './store-ui';
import { useToast } from './toast';
import { usePreferences } from '../store/preferences-context';
import { errorMessage } from '../lib/error-message';
import { deleteProductReview, saveProductReview, type ProductReview } from '../services/reviews-api';

export const ReviewFormSection = memo(function ReviewFormSection({
  productId,
  ownReview,
  disabled,
  onSaved,
}: {
  productId: string;
  ownReview: ProductReview | undefined;
  disabled: boolean;
  onSaved: () => Promise<void>;
}) {
  const { colors } = usePreferences();
  const { showToast } = useToast();
  const [rating, setRating] = useState(ownReview?.rating ?? 5);
  const [comment, setComment] = useState(ownReview?.comment ?? '');
  const [photosInput, setPhotosInput] = useState((ownReview?.photos ?? []).join('\n'));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    setRating(ownReview?.rating ?? 5);
    setComment(ownReview?.comment ?? '');
    setPhotosInput((ownReview?.photos ?? []).join('\n'));
  }, [ownReview?.id, ownReview?.rating, ownReview?.comment, ownReview?.photos]);

  const submit = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const photos = photosInput
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);
      await saveProductReview(productId, rating, comment, ownReview?.id, photos);
      setMessage('Your verified-buyer review was saved.');
      showToast('Review saved.');
      await onSaved();
    } catch (err) {
      setError(errorMessage(err, 'Could not save your review.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!ownReview) return;
    setBusy(true);
    setError('');
    try {
      await deleteProductReview(ownReview.id, productId);
      setComment('');
      setRating(5);
      setPhotosInput('');
      setMessage('Your review was removed.');
      await onSaved();
    } catch (err) {
      setError(errorMessage(err, 'Could not remove your review.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={[styles.reviewForm, { borderTopColor: colors.line }]}>
      <Text style={[styles.reviewFormTitle, { color: colors.ink }]}>
        {ownReview ? 'Update your review' : 'Bought this? Leave a review'}
      </Text>
      <View style={styles.ratingRow}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Pressable
            key={star}
            accessibilityRole="button"
            accessibilityLabel={`${star} star${star === 1 ? '' : 's'}`}
            accessibilityState={{ selected: rating === star }}
            onPress={() => setRating(star)}
            style={styles.starButton}
          >
            <Text style={[styles.ratingStar, { color: colors.line }, star <= rating && { color: colors.orange }]}>
              ★
            </Text>
          </Pressable>
        ))}
      </View>
      <TextField
        label="Your review"
        value={comment}
        onChangeText={setComment}
        multiline
        maxLength={2000}
        placeholder="Share what you think…"
        accessibilityLabel="Your review"
      />
      <TextField
        label="Photo URLs (optional, up to 4 https:// links, one per line)"
        value={photosInput}
        onChangeText={setPhotosInput}
        multiline
        autoCapitalize="none"
        placeholder="https://..."
        style={styles.photoInput}
      />
      {error ? <Text accessibilityRole="alert" style={[styles.reviewError, { color: colors.danger }]}>{error}</Text> : null}
      {message ? <Text style={[styles.reviewMessage, { color: colors.green }]}>{message}</Text> : null}
      <ActionButton
        title={busy ? 'Please wait…' : 'Submit review'}
        onPress={() => void submit()}
        disabled={busy || disabled}
      />
      {ownReview ? (
        <Pressable accessibilityRole="button" onPress={() => void remove()} disabled={busy} style={styles.deleteButton}>
          <Text style={[styles.deleteReview, { color: colors.danger }]}>Delete my review</Text>
        </Pressable>
      ) : null}
      <Text style={[styles.reviewNote, { color: colors.muted }]}>
        Reviews are available to customers who ordered this product.
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  reviewForm: { borderTopWidth: 1, paddingTop: 14, marginTop: 6 },
  reviewFormTitle: { fontSize: 15, fontWeight: '700' },
  ratingRow: { flexDirection: 'row', gap: 4, marginTop: 8, marginBottom: 12 },
  starButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  ratingStar: { fontSize: 28 },
  photoInput: { minHeight: 68 },
  reviewError: { fontSize: 13, lineHeight: 19, marginBottom: 10 },
  reviewMessage: { fontSize: 13, marginBottom: 10 },
  reviewNote: { fontSize: 12, lineHeight: 18, marginTop: 9 },
  deleteButton: { minHeight: 44, justifyContent: 'center', alignItems: 'center', marginTop: 6 },
  deleteReview: { fontSize: 13, fontWeight: '700' },
});
