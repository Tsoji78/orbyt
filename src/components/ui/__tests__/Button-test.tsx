import { fireEvent, render, screen } from '@testing-library/react-native';

import { Button, type ButtonVariant } from '../Button';

describe('Button', () => {
  it.each<ButtonVariant>(['primary', 'secondary', 'ghost', 'danger'])(
    'matches snapshot: %s',
    async (variant) => {
      await render(<Button label="Request seat" variant={variant} />);
      expect(screen.toJSON()).toMatchSnapshot();
    },
  );

  it('matches snapshot: loading and disabled', async () => {
    await render(<Button label="Pay" loading />);
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('renders its label and handles presses', async () => {
    const onPress = jest.fn();
    await render(<Button label="Request seat" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Request seat' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire while loading, shows a spinner and reports busy', async () => {
    const onPress = jest.fn();
    await render(<Button label="Pay" loading onPress={onPress} />);
    expect(screen.getByTestId('button-spinner')).toBeOnTheScreen();
    expect(screen.getByRole('button', { name: 'Pay' })).toBeBusy();
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });

  it('does not fire when disabled', async () => {
    const onPress = jest.fn();
    await render(<Button label="Pay" disabled onPress={onPress} />);
    expect(screen.getByRole('button')).toBeDisabled();
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
