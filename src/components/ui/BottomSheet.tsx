import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import { useCallback, useRef, type PropsWithChildren, type Ref } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { schemeVars, useTheme } from '@/theme/ThemeProvider';

export type BottomSheetRef = BottomSheetModal;

export interface BottomSheetProps extends PropsWithChildren {
  ref?: Ref<BottomSheetModal>;
  title?: string;
  /** Fixed snap points (e.g. ['40%', '85%']). Omit to size to content. */
  snapPoints?: (string | number)[];
  onDismiss?: () => void;
  /** Hide the × button (e.g. when the content has its own actions). */
  hideClose?: boolean;
}

/**
 * Themed wrapper around @gorhom/bottom-sheet's modal. Open with `ref.current?.present()`.
 * Needs <BottomSheetModalProvider> (mounted in the root layout).
 */
export function BottomSheet({
  ref,
  title,
  snapPoints,
  onDismiss,
  hideClose = false,
  children,
}: BottomSheetProps) {
  const { scheme, colors } = useTheme();
  const insets = useSafeAreaInsets();

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        pressBehavior="close"
        accessibilityLabel="Close sheet"
      />
    ),
    [],
  );

  // Keep our own handle (the close button needs it even when the caller passes a callback ref)
  // and forward the same instance to the caller's ref.
  const inner = useRef<BottomSheetModal | null>(null);
  const setRef = useCallback(
    (node: BottomSheetModal | null) => {
      inner.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );

  return (
    <BottomSheetModal
      ref={setRef}
      snapPoints={snapPoints}
      enableDynamicSizing={!snapPoints}
      onDismiss={onDismiss}
      backdropComponent={renderBackdrop}
      backgroundStyle={{ backgroundColor: colors['surface-elevated'] }}
      handleIndicatorStyle={{ backgroundColor: colors.border, width: 40 }}
      accessibilityLabel={title ?? 'Bottom sheet'}
    >
      {/* The modal renders in a portal: re-apply this subtree's theme variables. */}
      <BottomSheetView style={[schemeVars[scheme], { paddingBottom: insets.bottom + 16 }]}>
        {title || !hideClose ? (
          <View className="flex-row items-center justify-between px-5 pb-2">
            {title ? (
              <Text
                accessibilityRole="header"
                className="flex-1 font-semibold text-lg text-foreground"
              >
                {title}
              </Text>
            ) : (
              <View />
            )}
            {hideClose ? null : (
              <Pressable
                onPress={() => inner.current?.dismiss()}
                accessibilityRole="button"
                accessibilityLabel="Close"
                className="-mr-2 h-11 w-11 items-center justify-center rounded-full active:bg-surface"
              >
                <Text className="text-2xl text-foreground-muted">×</Text>
              </Pressable>
            )}
          </View>
        ) : null}
        <View className="px-5">{children}</View>
      </BottomSheetView>
    </BottomSheetModal>
  );
}
