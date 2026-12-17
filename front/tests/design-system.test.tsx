// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  APPLICATION_STATUSES,
  Button,
  Card,
  Input,
  Modal,
  StatusBadge,
  Table,
  Timeline,
  statusLabel,
} from '../src/design-system/index.js';

afterEach(cleanup);

describe('Button', () => {
  it('renders the selected variant and handles clicks', async () => {
    const onClick = vi.fn();
    render(
      <Button variant="danger" onClick={onClick}>
        Delete
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Delete' });
    expect(button).toHaveAttribute('data-variant', 'danger');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('is disabled and labelled while loading', () => {
    render(<Button loading>Save</Button>);
    const button = screen.getByRole('button', { name: 'Working…' });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('aria-busy', 'true');
  });
});

describe('Input', () => {
  it('links its label, hint and error to the input', () => {
    render(<Input label="Email" name="email" hint="Use your university email" error="Required" />);
    const input = screen.getByLabelText('Email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    const describedBy = input.getAttribute('aria-describedby') ?? '';
    expect(describedBy).toContain('hint');
    expect(describedBy).toContain('error');
    expect(screen.getByRole('alert')).toHaveTextContent('Required');
  });

  it('accepts typing', async () => {
    render(<Input label="Password" type="password" />);
    await userEvent.type(screen.getByLabelText('Password'), 'secret');
    expect(screen.getByLabelText('Password')).toHaveValue('secret');
  });
});

describe('StatusBadge', () => {
  it('renders every application status with a colour class', () => {
    for (const status of APPLICATION_STATUSES) {
      const { unmount } = render(<StatusBadge status={status} />);
      const badge = screen.getByText(statusLabel(status));
      expect(badge).toHaveAttribute('data-status', status);
      unmount();
    }
  });
});

describe('Card', () => {
  it('renders title, subtitle, actions and content', () => {
    render(
      <Card title="My applications" subtitle="Fall 2026" actions={<button>New</button>}>
        <p>Body content</p>
      </Card>,
    );
    expect(screen.getByRole('heading', { name: 'My applications' })).toBeInTheDocument();
    expect(screen.getByText('Fall 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'New' })).toBeInTheDocument();
    expect(screen.getByText('Body content')).toBeInTheDocument();
  });
});

type Row = { id: string; name: string; age: number };

const rows: Row[] = [
  { id: '1', name: 'Charlie', age: 30 },
  { id: '2', name: 'Alice', age: 25 },
  { id: '3', name: 'Bob', age: 40 },
];

const columns = [
  { key: 'name', header: 'Name', sortable: true },
  { key: 'age', header: 'Age', sortable: true, sortValue: (row: Row) => row.age },
];

describe('Table', () => {
  it('renders rows and shows an empty message', () => {
    const { rerender } = render(<Table columns={columns} rows={rows} rowKey={(row) => row.id} />);
    expect(screen.getByText('Charlie')).toBeInTheDocument();
    rerender(<Table columns={columns} rows={[]} rowKey={(row) => row.id} />);
    expect(screen.getByText('Nothing to show yet.')).toBeInTheDocument();
  });

  it('sorts by a column ascending then descending', async () => {
    render(<Table columns={columns} rows={rows} rowKey={(row) => row.id} />);

    const bodyNames = () =>
      screen
        .getAllByRole('row')
        .slice(1)
        .map((row) => row.querySelector('td')?.textContent);

    await userEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(bodyNames()).toEqual(['Alice', 'Bob', 'Charlie']);

    await userEvent.click(screen.getByRole('button', { name: /Name/ }));
    expect(bodyNames()).toEqual(['Charlie', 'Bob', 'Alice']);
  });

  it('sorts numeric columns numerically', async () => {
    render(<Table columns={columns} rows={rows} rowKey={(row) => row.id} />);
    await userEvent.click(screen.getByRole('button', { name: /Age/ }));
    const cells = screen
      .getAllByRole('row')
      .slice(1)
      .map((row) => row.querySelectorAll('td')[1]?.textContent);
    expect(cells).toEqual(['25', '30', '40']);
  });
});

describe('Modal', () => {
  it('renders nothing when closed', () => {
    render(
      <Modal open={false} title="Review" onClose={() => undefined}>
        body
      </Modal>,
    );
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes on the close button and on Escape', async () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Review" onClose={onClose}>
        body
      </Modal>,
    );
    expect(screen.getByRole('dialog', { name: 'Review' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Close dialog' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('Timeline', () => {
  it('renders entries in order and handles empty history', () => {
    const { rerender } = render(
      <Timeline
        items={[
          { label: 'Submitted', at: '2026-12-01T10:00:00Z' },
          { label: 'Under review', description: 'Registrar opened it' },
        ]}
      />,
    );
    const labels = screen.getAllByRole('listitem').map((item) => item.textContent ?? '');
    expect(labels[0]).toContain('Submitted');
    expect(labels[1]).toContain('Under review');

    rerender(<Timeline items={[]} />);
    expect(screen.getByText('No history yet.')).toBeInTheDocument();
  });
});
