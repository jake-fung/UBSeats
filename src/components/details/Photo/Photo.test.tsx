import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Photo } from './Photo';

const frame = (img: HTMLElement) => img.parentElement!;

describe('Photo', () => {
  it('shows a placeholder until the image loads', () => {
    render(<Photo src="/a.jpg" alt="ICICS" />);
    const img = screen.getByRole('img', { name: 'ICICS' });
    expect(frame(img)).toHaveAttribute('aria-busy', 'true');

    fireEvent.load(img);
    expect(frame(img)).toHaveAttribute('aria-busy', 'false');
  });

  it('brings the placeholder back when the photo changes', () => {
    const { rerender } = render(<Photo src="/a.jpg" alt="ICICS" />);
    fireEvent.load(screen.getByRole('img', { name: 'ICICS' }));

    rerender(<Photo src="/b.jpg" alt="Koerner" />);
    const img = screen.getByRole('img', { name: 'Koerner' });
    expect(img).toHaveAttribute('src', '/b.jpg');
    expect(frame(img)).toHaveAttribute('aria-busy', 'true');
  });

  it('removes itself when the image fails to load', () => {
    render(<Photo src="/missing.jpg" alt="ICICS" />);
    fireEvent.error(screen.getByRole('img', { name: 'ICICS' }));
    expect(screen.queryByRole('img', { name: 'ICICS' })).not.toBeInTheDocument();
  });
});
