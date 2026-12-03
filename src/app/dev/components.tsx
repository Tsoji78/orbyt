import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { Redirect } from 'expo-router';
import { useRef, useState, type PropsWithChildren } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  EmptyState,
  ErrorState,
  MoneyText,
  OfflineBannerView,
  OTPInput,
  RatingStars,
  ScreenHeader,
  SegmentedToggle,
  SkeletonCard,
  SkeletonGroup,
  SkeletonText,
  TextInput,
} from '@/components/ui';
import { toNgE164 } from '@/lib/phone';
import { ThemeProvider, useTheme } from '@/theme/ThemeProvider';
import { palette, type ColorScheme } from '@/theme/tokens';

type SchemeChoice = 'system' | ColorScheme;

/** Hidden, dev-only gallery: /dev/components. Previews every UI component in light and dark. */
export default function ComponentGallery() {
  const system = useTheme().scheme;
  const [choice, setChoice] = useState<SchemeChoice>('system');

  if (!__DEV__) return <Redirect href="/" />;

  return (
    <ThemeProvider scheme={choice === 'system' ? system : choice}>
      <SafeAreaView className="flex-1 bg-background" edges={['top', 'left', 'right']}>
        <ScreenHeader title="Components" subtitle="ORBYT UI kit · dev only" large />
        <View className="px-5 pb-3">
          <SegmentedToggle
            accessibilityLabel="Preview theme"
            value={choice}
            onChange={setChoice}
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
          />
        </View>
        <Gallery />
      </SafeAreaView>
    </ThemeProvider>
  );
}

function Section({ title, children }: PropsWithChildren<{ title: string }>) {
  return (
    <View className="gap-3 border-t border-border px-5 py-5">
      <Text
        accessibilityRole="header"
        className="font-semibold text-xs uppercase tracking-widest text-foreground-muted"
      >
        {title}
      </Text>
      {children}
    </View>
  );
}

function Gallery() {
  const { colors } = useTheme();
  const sheetRef = useRef<BottomSheetModal>(null);
  const [mode, setMode] = useState<'rider' | 'driver'>('rider');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [otp, setOtp] = useState('');
  const [otpDone, setOtpDone] = useState<string | null>(null);
  const [chips, setChips] = useState<Record<string, boolean>>({ 'Women only': true });
  const [rating, setRating] = useState(4);
  const [loading, setLoading] = useState(false);

  const phoneError =
    phone.length === 10 && !toNgE164(phone) ? 'Nigerian mobiles start with 7, 8 or 9' : undefined;

  return (
    <ScrollView contentContainerClassName="pb-16" keyboardShouldPersistTaps="handled">
      <Section title="Colour tokens">
        <View className="flex-row flex-wrap gap-2">
          {Object.entries(palette.brand).map(([k, hex]) => (
            <View key={k} className="items-center gap-1">
              <View
                style={{ backgroundColor: hex }}
                className="h-10 w-10 rounded-md border border-border"
              />
              <Text className="text-[10px] text-foreground-muted">{k}</Text>
            </View>
          ))}
        </View>
        <View className="flex-row flex-wrap gap-2">
          {Object.entries(colors).map(([k, hex]) => (
            <View
              key={k}
              className="flex-row items-center gap-1.5 rounded-full border border-border px-2 py-1"
            >
              <View
                style={{ backgroundColor: hex }}
                className="h-4 w-4 rounded-full border border-border"
              />
              <Text className="text-xs text-foreground">{k}</Text>
            </View>
          ))}
        </View>
      </Section>

      <Section title="Typography (Inter)">
        <Text className="font-bold text-3xl text-foreground">Bold 30 · Where to?</Text>
        <Text className="font-semibold text-xl text-foreground">SemiBold 20 · Kubwa → CBD</Text>
        <Text className="font-medium text-base text-foreground">
          Medium 16 · Pickup at Berger Junction
        </Text>
        <Text className="font-sans text-base text-foreground-muted">
          Regular 16 · muted body text
        </Text>
      </Section>

      <Section title="Segmented toggle">
        <SegmentedToggle
          accessibilityLabel="App mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'rider', label: 'Ride' },
            { value: 'driver', label: 'Drive' },
          ]}
        />
      </Section>

      <Section title="Buttons">
        <Button label="Request seat" />
        <Button label="Top up wallet" variant="secondary" />
        <Button label="View route" variant="ghost" />
        <Button label="Cancel booking" variant="danger" />
        <Button
          label={loading ? 'Paying…' : 'Pay ₦710 (tap to load)'}
          loading={loading}
          onPress={() => {
            setLoading(true);
            setTimeout(() => setLoading(false), 1500);
          }}
        />
        <Button label="Disabled" disabled />
        <View className="flex-row gap-2">
          <Button label="Small" size="sm" className="flex-1" />
          <Button label="Small danger" size="sm" variant="danger" className="flex-1" />
        </View>
      </Section>

      <Section title="Text inputs">
        <TextInput
          label="Full name"
          placeholder="As on your NIN"
          value={name}
          onChangeText={setName}
          hint="Shown to drivers as your first name only"
        />
        <TextInput
          label="Phone number"
          variant="phone"
          value={phone}
          onChangeText={setPhone}
          error={phoneError}
          hint={
            toNgE164(phone)
              ? `Will send OTP to ${toNgE164(phone)}`
              : 'Try pasting +234 803 123 4567'
          }
        />
        <TextInput
          label="Plate number"
          value="ABJ 123 XY"
          error="This plate is already registered"
        />
        <TextInput label="Disabled" value="Read only" editable={false} />
      </Section>

      <Section title="OTP input">
        <OTPInput
          value={otp}
          onChange={(c) => {
            setOtp(c);
            setOtpDone(null);
          }}
          onComplete={setOtpDone}
        />
        <Text className="text-sm text-foreground-muted">
          {otpDone ? `onComplete fired with ${otpDone}` : 'Type or paste 6 digits'}
        </Text>
        <OTPInput value="12" onChange={() => {}} error="That code is wrong. 2 attempts left." />
      </Section>

      <Section title="Cards">
        <Card>
          <View className="flex-row items-center gap-3">
            <Avatar name="Amaka Obi" verified />
            <View className="flex-1 gap-1">
              <Text className="font-semibold text-base text-foreground">
                Amaka · Toyota Corolla
              </Text>
              <RatingStars value={4.8} size="sm" count={128} />
            </View>
            <MoneyText kobo={71000} className="text-lg text-primary" />
          </View>
        </Card>
        <Card
          variant="outline"
          onPress={() => {}}
          accessibilityLabel="Kubwa to CBD, 7:10, 2 seats left"
        >
          <Text className="font-semibold text-foreground">Pressable outline card</Text>
          <Text className="text-sm text-foreground-muted">Kubwa → CBD · 7:10 · 2 seats left</Text>
        </Card>
        <Card variant="filled">
          <Text className="text-foreground">Filled card</Text>
        </Card>
      </Section>

      <Section title="Avatars">
        <View className="flex-row items-end gap-3">
          <Avatar name="Chidi" size="sm" />
          <Avatar name="Amaka Obi" size="md" verified />
          <Avatar name="Tunde Bakare" size="lg" uri="https://invalid.example/broken.jpg" />
          <Avatar name="Zainab Musa" size="xl" verified />
        </View>
      </Section>

      <Section title="Badges & chips">
        <View className="flex-row flex-wrap gap-2">
          <Badge label="Neutral" />
          <Badge label="Same org" tone="primary" />
          <Badge label="Confirmed" tone="success" />
          <Badge label="Running late" tone="warning" />
          <Badge label="Cancelled" tone="danger" />
        </View>
        <View className="flex-row flex-wrap gap-2">
          {['Women only', 'Same org', 'AC', 'Quiet ride'].map((c) => (
            <Chip
              key={c}
              label={c}
              selected={!!chips[c]}
              onPress={() => setChips((s) => ({ ...s, [c]: !s[c] }))}
            />
          ))}
          <Chip label="Disabled" disabled />
        </View>
      </Section>

      <Section title="Rating stars">
        <RatingStars value={4.6} showValue count={128} />
        <RatingStars value={3.3} size="lg" showValue />
        <Text className="text-sm text-foreground-muted">Input (tap a star): {rating}</Text>
        <RatingStars value={rating} onChange={setRating} size="lg" />
      </Section>

      <Section title="Money (kobo → naira)">
        {[0, 5000, 71000, 150000, 150050, 123456789, -20000].map((k) => (
          <View key={k} className="flex-row justify-between">
            <Text className="text-sm text-foreground-muted">{k.toLocaleString('en-NG')} kobo</Text>
            <MoneyText kobo={k} className={k < 0 ? 'text-danger' : undefined} />
          </View>
        ))}
      </Section>

      <Section title="Offline banner">
        <OfflineBannerView visible className="rounded-md" />
      </Section>

      <Section title="Skeletons">
        <SkeletonCard />
        <SkeletonGroup>
          <SkeletonText lines={3} />
        </SkeletonGroup>
      </Section>

      <Section title="Empty & error states">
        <Card variant="outline">
          <EmptyState
            title="No rides yet"
            message="When you book a seat it will show up here."
            action={{ label: 'Find a ride', onPress: () => {} }}
          />
        </Card>
        <Card variant="outline">
          <ErrorState onRetry={() => {}} />
        </Card>
      </Section>

      <Section title="Bottom sheet">
        <Button
          label="Open bottom sheet"
          variant="secondary"
          onPress={() => sheetRef.current?.present()}
        />
        <BottomSheet ref={sheetRef} title="Cancel this booking?">
          <View className="gap-3">
            <Text className="text-base text-foreground-muted">
              Your driver is on the way, so a late-cancellation fee applies.
            </Text>
            <View className="flex-row justify-between">
              <Text className="text-foreground">Fee</Text>
              <MoneyText kobo={17750} />
            </View>
            <Button
              label="Cancel booking"
              variant="danger"
              onPress={() => sheetRef.current?.dismiss()}
            />
            <Button
              label="Keep my seat"
              variant="ghost"
              onPress={() => sheetRef.current?.dismiss()}
            />
          </View>
        </BottomSheet>
      </Section>
    </ScrollView>
  );
}
