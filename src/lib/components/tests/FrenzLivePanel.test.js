import { expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/svelte';
import { getFrenzNativeRecent } from '../../services/tauri.js';
import FrenzLivePanel from '../FrenzLivePanel.svelte';

vi.mock('../../services/tauri.js', () => ({ getFrenzNativeRecent: vi.fn(async () => []) }));

const model = (name, channels, values) => ({
  name,
  channels,
  t: values[0].map((_, i) => i * 5),
  values,
});
const tile = label => screen.getByText(label).closest('.tile');

it('shows breathing and oxygen from the openfrenz models, and says when not to trust them', async () => {
  getFrenzNativeRecent.mockResolvedValue([
    model('breathing', ['breathing:rate_bpm', 'breathing:quality'], [[14.2], [0.7]]),
    model(
      'oxygen',
      ['oxygen:ratio', 'oxygen:spo2_percent', 'oxygen:quality'],
      [[0.48], [98.0], [0.95]]
    ),
  ]);
  const { unmount } = render(FrenzLivePanel, { isOpen: true, device: 'FRENZT01' });
  await waitFor(() => expect(tile('Breathing')).toHaveTextContent('14/ min'));
  expect(tile('Breathing')).toHaveTextContent('experimental, not validated');
  expect(tile('Oxygen')).toHaveTextContent('98%');
  expect(tile('Oxygen')).toHaveTextContent('experimental, uncalibrated');
  unmount();

  getFrenzNativeRecent.mockResolvedValue([
    model('breathing', ['breathing:rate_bpm', 'breathing:quality'], [[7.5], [0.3]]),
    model(
      'oxygen',
      ['oxygen:ratio', 'oxygen:spo2_percent', 'oxygen:quality'],
      [[0.7], [92.5], [0.6]]
    ),
  ]);
  render(FrenzLivePanel, { isOpen: true, device: 'FRENZT01' });
  await waitFor(() => expect(tile('Breathing')).toHaveTextContent('no clear rhythm, unreliable'));
  expect(tile('Oxygen')).toHaveTextContent('weak signal, unreliable');
});

it('asks for more pulse before either model has answered', async () => {
  getFrenzNativeRecent.mockResolvedValue([]);
  render(FrenzLivePanel, { isOpen: true, device: 'FRENZT01' });
  await waitFor(() => expect(tile('Breathing')).toHaveTextContent('needs 60 s of pulse'));
  expect(tile('Breathing')).toHaveTextContent('—/ min');
  expect(tile('Oxygen')).toHaveTextContent('needs 20 s of pulse');
});
