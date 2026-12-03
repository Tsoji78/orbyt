/** Components that talk to native modules: OfflineBanner (NetInfo), BottomSheet (gorhom). */
import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import { useNetInfo } from '@react-native-community/netinfo';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BottomSheet } from '../BottomSheet';
import { OfflineBanner, OfflineBannerView } from '../OfflineBanner';

const mockedUseNetInfo = useNetInfo as jest.Mock;

describe('OfflineBanner', () => {
  afterEach(() => mockedUseNetInfo.mockReset());

  it('matches snapshot (visible view)', async () => {
    await render(<OfflineBannerView visible />);
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it.each([
    [{ isConnected: false, isInternetReachable: false }, true],
    [{ isConnected: true, isInternetReachable: false }, true], // wifi with no internet
    [{ isConnected: true, isInternetReachable: true }, false],
    [{ isConnected: true, isInternetReachable: null }, false], // not known yet: don't flash
    [{ isConnected: null, isInternetReachable: null }, false],
  ])('NetInfo %p → visible %p', async (state, visible) => {
    mockedUseNetInfo.mockReturnValue(state);
    await render(<OfflineBanner />);
    if (visible) expect(screen.getByRole('alert')).toBeOnTheScreen();
    else expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('BottomSheet', () => {
  const metrics = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 },
  };

  it('matches snapshot', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <BottomSheet title="Cancel this booking?">
          <Text>Body</Text>
        </BottomSheet>
      </SafeAreaProvider>,
    );
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('has a header and a labelled 44pt close button that dismisses', async () => {
    const ref = createRef<BottomSheetModal>();
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <BottomSheet ref={ref} title="Filters">
          <Text>Body</Text>
        </BottomSheet>
      </SafeAreaProvider>,
    );
    expect(screen.getByRole('header', { name: 'Filters' })).toBeOnTheScreen();
    const dismiss = jest.spyOn(ref.current as BottomSheetModal, 'dismiss');
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(dismiss).toHaveBeenCalled();
  });

  it('close button still works when the caller passes a callback ref', async () => {
    let instance: BottomSheetModal | null = null;
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <BottomSheet ref={(node) => void (instance = node)} title="Filters">
          <Text>Body</Text>
        </BottomSheet>
      </SafeAreaProvider>,
    );
    expect(instance).not.toBeNull();
    const dismiss = jest.spyOn(instance as unknown as BottomSheetModal, 'dismiss');
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));
    expect(dismiss).toHaveBeenCalled();
  });
});
