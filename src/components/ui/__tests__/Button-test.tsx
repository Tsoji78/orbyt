import { fireEvent, render, screen } from '@testing-library/react-native';

import { Button } from '../Button';

describe('Button', () => {
  it('renders its label and handles presses', async () => {
    const onPress = jest.fn();
    await render(<Button label="Request seat" onPress={onPress} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Request seat' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire while loading and shows a spinner', async () => {
    const onPress = jest.fn();
    await render(<Button label="Pay" loading onPress={onPress} />);

    expect(screen.getByTestId('button-spinner')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });
});
