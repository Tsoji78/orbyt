import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { OTPInput } from '../OTPInput';

function Harness({ onComplete }: { onComplete: (c: string) => void }) {
  const [v, setV] = useState('');
  return <OTPInput testID="otp" value={v} onChange={setV} onComplete={onComplete} />;
}

describe('OTPInput', () => {
  it('matches snapshot: partially filled', async () => {
    await render(<OTPInput value="123" onChange={() => {}} />);
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('matches snapshot: error', async () => {
    await render(<OTPInput value="12" onChange={() => {}} error="Wrong code" />);
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('auto-advances: each typed digit fills the next box', async () => {
    const onComplete = jest.fn();
    await render(<Harness onComplete={onComplete} />);
    const input = screen.getByTestId('otp');
    await fireEvent.changeText(input, '1');
    await fireEvent.changeText(input, '12');
    expect(screen.getByText('1', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.getByText('2', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it('accepts a pasted code with spaces/dashes and fires onComplete once', async () => {
    const onComplete = jest.fn();
    await render(<Harness onComplete={onComplete} />);
    const input = screen.getByTestId('otp');
    await fireEvent.changeText(input, '482 - 915');
    expect(onComplete).toHaveBeenCalledWith('482915');
    await fireEvent.changeText(input, '4829159'); // extra digit ignored, no second call
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it('exposes one labelled field to screen readers', async () => {
    await render(<OTPInput value="" onChange={() => {}} />);
    expect(screen.getByLabelText('Verification code, 6 digits')).toBeOnTheScreen();
  });
});
