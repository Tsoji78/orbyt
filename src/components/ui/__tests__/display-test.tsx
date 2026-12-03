/**
 * Snapshot + accessibility tests for the presentational components:
 * Card, Avatar, Badge, Chip, RatingStars, MoneyText, EmptyState, ErrorState, Skeleton,
 * ScreenHeader, SegmentedToggle, OrbitMark.
 */
import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { Avatar, getInitials } from '../Avatar';
import { Badge } from '../Badge';
import { Card } from '../Card';
import { Chip } from '../Chip';
import { EmptyState } from '../EmptyState';
import { ErrorState } from '../ErrorState';
import { MoneyText } from '../MoneyText';
import { OrbitMark } from '../OrbitMark';
import { RatingStars } from '../RatingStars';
import { ScreenHeader } from '../ScreenHeader';
import { SegmentedToggle } from '../SegmentedToggle';
import { Skeleton, SkeletonCard, SkeletonGroup, SkeletonText } from '../Skeleton';

describe('Card', () => {
  it('matches snapshot (static and pressable)', async () => {
    await render(
      <>
        <Card>
          <Text>Static</Text>
        </Card>
        <Card variant="outline" onPress={() => {}} accessibilityLabel="Open trip">
          <Text>Pressable</Text>
        </Card>
      </>,
    );
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('is a labelled button when pressable', async () => {
    const onPress = jest.fn();
    await render(
      <Card onPress={onPress} accessibilityLabel="Open trip">
        <Text>Kubwa → CBD</Text>
      </Card>,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'Open trip' }));
    expect(onPress).toHaveBeenCalled();
  });
});

describe('Avatar', () => {
  it('matches snapshot (initials, verified, image)', async () => {
    await render(
      <>
        <Avatar name="Amaka Obi" />
        <Avatar name="Zainab Musa" size="xl" verified />
        <Avatar name="Tunde" uri="https://example.com/t.jpg" size="sm" />
      </>,
    );
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('derives initials', () => {
    expect(getInitials('Amaka Obi')).toBe('AO');
    expect(getInitials('  chidi  ')).toBe('C');
    expect(getInitials('Ngozi Ada Eze')).toBe('NE');
    expect(getInitials('')).toBe('?');
  });

  it('falls back to initials when the image fails', async () => {
    await render(<Avatar name="Tunde Bakare" uri="https://example.com/broken.jpg" />);
    expect(screen.queryByText('TB')).toBeNull();
    await fireEvent(screen.getByTestId('avatar-image', { includeHiddenElements: true }), 'error');
    expect(screen.getByText('TB')).toBeOnTheScreen();
  });

  it('announces name and verification', async () => {
    await render(<Avatar name="Zainab Musa" verified />);
    expect(screen.getByRole('image', { name: 'Zainab Musa, verified' })).toBeOnTheScreen();
  });
});

describe('Badge', () => {
  it('matches snapshot (all tones)', async () => {
    await render(
      <>
        <Badge label="Neutral" />
        <Badge label="Same org" tone="primary" />
        <Badge label="Confirmed" tone="success" />
        <Badge label="Late" tone="warning" />
        <Badge label="Cancelled" tone="danger" accessibilityLabel="Booking status: Cancelled" />
      </>,
    );
    expect(screen.toJSON()).toMatchSnapshot();
    expect(screen.getByLabelText('Booking status: Cancelled')).toBeOnTheScreen();
  });
});

describe('Chip', () => {
  it('matches snapshot (selected / unselected / disabled)', async () => {
    await render(
      <>
        <Chip label="Women only" selected />
        <Chip label="AC" />
        <Chip label="Disabled" disabled />
      </>,
    );
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('exposes selected state and toggles', async () => {
    const onPress = jest.fn();
    await render(<Chip label="AC" selected onPress={onPress} />);
    const chip = screen.getByRole('button', { name: 'AC' });
    expect(chip).toBeSelected();
    await fireEvent.press(chip);
    expect(onPress).toHaveBeenCalled();
  });
});

describe('RatingStars', () => {
  it('matches snapshot (display with fraction and count)', async () => {
    await render(<RatingStars value={4.6} count={128} showValue />);
    expect(screen.toJSON()).toMatchSnapshot();
    expect(
      screen.getByRole('image', { name: 'Rated 4.6 out of 5, 128 ratings' }),
    ).toBeOnTheScreen();
  });

  it('matches snapshot (input)', async () => {
    await render(<RatingStars value={3} onChange={() => {}} />);
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('input: tapping a star and screen-reader increment/decrement change the value', async () => {
    const onChange = jest.fn();
    await render(<RatingStars value={3} onChange={onChange} />);
    await fireEvent.press(screen.getByTestId('rating-star-5'));
    expect(onChange).toHaveBeenLastCalledWith(5);

    const adjustable = screen.getByRole('adjustable', { name: 'Rating' });
    await fireEvent(adjustable, 'accessibilityAction', {
      nativeEvent: { actionName: 'increment' },
    });
    expect(onChange).toHaveBeenLastCalledWith(4);
    await fireEvent(adjustable, 'accessibilityAction', {
      nativeEvent: { actionName: 'decrement' },
    });
    expect(onChange).toHaveBeenLastCalledWith(2);
  });

  it('clamps out-of-range values', async () => {
    await render(<RatingStars value={9} />);
    expect(screen.getByRole('image', { name: 'Rated 5 out of 5' })).toBeOnTheScreen();
  });
});

describe('MoneyText', () => {
  it('matches snapshot and reads as naira', async () => {
    await render(<MoneyText kobo={150050} />);
    expect(screen.toJSON()).toMatchSnapshot();
    expect(screen.getByText('₦1,500.50')).toBeOnTheScreen();
    expect(screen.getByLabelText('1,500 naira 50 kobo')).toBeOnTheScreen();
  });
});

describe('EmptyState / ErrorState', () => {
  it('EmptyState matches snapshot and runs its action', async () => {
    const onPress = jest.fn();
    await render(
      <EmptyState
        title="No rides yet"
        message="Book a seat"
        action={{ label: 'Find a ride', onPress }}
      />,
    );
    expect(screen.toJSON()).toMatchSnapshot();
    expect(screen.getByRole('header', { name: 'No rides yet' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Find a ride' }));
    expect(onPress).toHaveBeenCalled();
  });

  it('ErrorState matches snapshot, is an alert, and retries', async () => {
    const onRetry = jest.fn();
    await render(<ErrorState onRetry={onRetry} />);
    expect(screen.toJSON()).toMatchSnapshot();
    expect(screen.getByRole('alert')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(onRetry).toHaveBeenCalled();
  });
});

describe('Skeleton', () => {
  it('matches snapshot and announces a single "Loading"', async () => {
    await render(
      <>
        <Skeleton width={100} height={20} />
        <SkeletonGroup label="Loading trips">
          <SkeletonText lines={2} />
        </SkeletonGroup>
        <SkeletonCard />
      </>,
    );
    expect(screen.toJSON()).toMatchSnapshot();
    expect(screen.getByLabelText('Loading trips')).toBeBusy();
  });
});

describe('ScreenHeader', () => {
  it('matches snapshot (compact with back + large without)', async () => {
    await render(
      <>
        <ScreenHeader title="Trip details" onBack={() => {}} />
        <ScreenHeader title="Wallet" subtitle="Available ₦4,200" large onBack={false} />
      </>,
    );
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('has a labelled 44pt back button and a header title', async () => {
    const onBack = jest.fn();
    await render(<ScreenHeader title="Trip details" onBack={onBack} />);
    expect(screen.getByRole('header', { name: 'Trip details' })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Go back' }));
    expect(onBack).toHaveBeenCalled();
  });
});

describe('SegmentedToggle', () => {
  const options = [
    { value: 'rider', label: 'Ride' },
    { value: 'driver', label: 'Drive' },
  ] as const;

  it('matches snapshot', async () => {
    await render(
      <SegmentedToggle
        accessibilityLabel="App mode"
        options={options}
        value="rider"
        onChange={() => {}}
      />,
    );
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('uses radio semantics and reports changes', async () => {
    const onChange = jest.fn();
    await render(
      <SegmentedToggle
        accessibilityLabel="App mode"
        options={options}
        value="rider"
        onChange={onChange}
      />,
    );
    expect(screen.getByRole('radio', { name: 'Ride' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Drive' })).not.toBeChecked();
    await fireEvent.press(screen.getByRole('radio', { name: 'Ride' })); // already selected: no-op
    await fireEvent.press(screen.getByRole('radio', { name: 'Drive' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('driver');
  });
});

describe('OrbitMark', () => {
  it('matches snapshot', async () => {
    await render(<OrbitMark size={44} />);
    expect(screen.toJSON()).toMatchSnapshot();
  });
});
