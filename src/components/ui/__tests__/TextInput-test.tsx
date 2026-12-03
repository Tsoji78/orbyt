import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';

import { TextInput } from '../TextInput';

function PhoneHarness({ onDigits }: { onDigits: (d: string) => void }) {
  const [v, setV] = useState('');
  return (
    <TextInput
      label="Phone number"
      variant="phone"
      value={v}
      onChangeText={(d) => {
        setV(d);
        onDigits(d);
      }}
    />
  );
}

describe('TextInput', () => {
  it('matches snapshot: default with hint', async () => {
    await render(<TextInput label="Full name" value="" hint="As on your NIN" />);
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('matches snapshot: error', async () => {
    await render(<TextInput label="Plate" value="ABJ" error="Already registered" />);
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('matches snapshot: phone variant', async () => {
    await render(<TextInput label="Phone number" variant="phone" value="8031234567" />);
    expect(screen.toJSON()).toMatchSnapshot();
  });

  it('labels the field and announces the error', async () => {
    await render(<TextInput label="Plate" value="" error="Already registered" />);
    expect(screen.getByLabelText('Plate')).toBeOnTheScreen();
    expect(screen.getByRole('alert')).toHaveTextContent('Already registered');
  });

  it('phone: normalises pasted +234 / leading 0 and displays 3-3-4', async () => {
    const onDigits = jest.fn();
    await render(<PhoneHarness onDigits={onDigits} />);
    const input = screen.getByLabelText('Phone number, Nigerian number after +234');

    await fireEvent.changeText(input, '+234 803 123 4567');
    expect(onDigits).toHaveBeenLastCalledWith('8031234567');
    expect(input).toHaveDisplayValue('803 123 4567');

    await fireEvent.changeText(input, '0706');
    expect(onDigits).toHaveBeenLastCalledWith('706');
  });
});
