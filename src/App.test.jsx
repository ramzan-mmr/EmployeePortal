import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, test, vi } from 'vitest';
import App from './App';

const alice = {
  _id: 'a', name: 'Alice Example', email: 'alice@example.test',
  number: '0123', nic: 'sample-a', address: 'First Address',
};
const bob = {
  _id: 'b', name: 'Bob Example', email: 'bob@example.test',
  number: '0456', nic: 'sample-b', address: 'Second Address',
};

const request = vi.fn();

function reply(data, status = 200) {
  return Promise.resolve(new Response(JSON.stringify(data), { status }));
}

function employeeRow(name) {
  return within(screen.getByRole('row', { name: new RegExp(name) }));
}

async function renderEmployees() {
  request.mockImplementation(() => reply({ status: 'SUCCESS', data: [alice, bob] }));
  render(<App />);
  await screen.findByText(alice.name);
}

beforeEach(() => {
  request.mockReset();
  vi.stubGlobal('fetch', request);
});

test('updates a single field while preserving the existing employee details', async () => {
  await renderEmployees();
  request.mockImplementationOnce(() => reply({ status: 'SUCCESS' }));
  fireEvent.click(employeeRow(alice.name).getByRole('button', { name: 'Edit' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Edit Employee' }));
  expect(dialog.getByLabelText('Email')).toHaveValue(alice.email);
  fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'Alice Updated' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Save Employee' }));

  const { _id, ...fields } = alice;
  expect(request).toHaveBeenNthCalledWith(2, expect.stringMatching(/\/employee\/a$/), expect.objectContaining({
    method: 'PUT',
    body: JSON.stringify({ ...fields, name: 'Alice Updated' }),
  }));
  await screen.findByText('Employee updated.');
  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
});

test('cancels a delete, views another record, and deletes only the confirmed employee', async () => {
  await renderEmployees();
  fireEvent.click(employeeRow(alice.name).getByRole('button', { name: 'Delete' }));
  const firstConfirmation = within(screen.getByRole('dialog', { name: 'Delete Employee' }));
  expect(firstConfirmation.getByText(alice.name)).toBeInTheDocument();
  fireEvent.click(firstConfirmation.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

  fireEvent.click(employeeRow(bob.name).getByRole('button', { name: 'View' }));
  const view = within(screen.getByRole('dialog', { name: 'View Employee Data' }));
  expect(view.getByLabelText('Name')).toHaveValue(bob.name);
  expect(view.queryByRole('button', { name: 'Delete Employee' })).not.toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(view.getByText('Close', { selector: 'button' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

  request.mockResolvedValueOnce(new Response(null, { status: 204 }));
  request.mockImplementationOnce(() => reply({ status: 'SUCCESS', data: [alice] }));
  fireEvent.click(employeeRow(bob.name).getByRole('button', { name: 'Delete' }));
  const confirmation = within(screen.getByRole('dialog', { name: 'Delete Employee' }));
  expect(confirmation.getByText(bob.name)).toBeInTheDocument();
  fireEvent.click(confirmation.getByRole('button', { name: 'Delete Employee' }));
  expect(request).toHaveBeenNthCalledWith(2, expect.stringMatching(/\/employee\/b$/), expect.objectContaining({
    method: 'DELETE',
  }));
  await screen.findByText('Employee deleted.');
  await screen.findByText(alice.name);
  expect(screen.queryByText(bob.name)).not.toBeInTheDocument();
});

test('opens a fresh Add form, rejects invalid email, and submits valid data', async () => {
  await renderEmployees();
  fireEvent.click(employeeRow(alice.name).getByRole('button', { name: 'Edit' }));
  const edit = within(screen.getByRole('dialog', { name: 'Edit Employee' }));
  fireEvent.change(edit.getByLabelText('Name'), { target: { value: 'Discarded name' } });
  fireEvent.click(edit.getByRole('button', { name: 'Cancel' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

  fireEvent.click(screen.getByRole('button', { name: 'Add New Employee' }));
  const add = within(screen.getByRole('dialog', { name: 'Add New Employee' }));
  expect(add.getByLabelText('Name')).toHaveValue('');
  fireEvent.change(add.getByLabelText('Name'), { target: { value: 'New Employee' } });
  fireEvent.change(add.getByLabelText('Email'), { target: { value: 'invalid-email' } });
  fireEvent.click(add.getByRole('button', { name: 'Save Employee' }));
  expect(request).toHaveBeenCalledTimes(1);

  request.mockImplementationOnce(() => reply({ status: 'SUCCESS' }, 201));
  fireEvent.change(add.getByLabelText('Email'), { target: { value: 'new@example.test' } });
  fireEvent.click(add.getByRole('button', { name: 'Save Employee' }));
  expect(request).toHaveBeenNthCalledWith(2, expect.stringMatching(/\/employee$/), expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({ name: 'New Employee', email: 'new@example.test', number: '', nic: '', address: '' }),
  }));
  await screen.findByText('Employee added.');
  await waitFor(() => expect(request).toHaveBeenCalledTimes(3));
});

test('shows a connection failure and allows retrying the list', async () => {
  request.mockRejectedValueOnce(new TypeError('Network failure'));
  request.mockImplementationOnce(() => reply({ status: 'SUCCESS', data: [] }));
  render(<App />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not connect to the employee API.');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('No employees found.')).toBeInTheDocument();
});

test('shows server errors without clearing the edit or making duplicate writes', async () => {
  await renderEmployees();
  let finishRequest;
  request.mockImplementationOnce(() => new Promise(resolve => { finishRequest = resolve; }));
  fireEvent.click(employeeRow(alice.name).getByRole('button', { name: 'Edit' }));
  const dialog = within(screen.getByRole('dialog', { name: 'Edit Employee' }));
  fireEvent.change(dialog.getByLabelText('Name'), { target: { value: 'Keep this value' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Save Employee' }));
  const saving = dialog.getByRole('button', { name: 'Saving…' });
  expect(saving).toBeDisabled();
  fireEvent.click(saving);
  expect(request).toHaveBeenCalledTimes(2);

  finishRequest(new Response(JSON.stringify({ message: 'Update rejected.' }), { status: 422 }));
  expect(await dialog.findByRole('alert')).toHaveTextContent('Update rejected.');
  expect(dialog.getByLabelText('Name')).toHaveValue('Keep this value');
  expect(dialog.getByRole('button', { name: 'Save Employee' })).toBeEnabled();
});
