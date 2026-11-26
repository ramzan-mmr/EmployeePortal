import { useEffect, useState } from 'react';
import { Alert, Button, Form, Modal } from 'react-bootstrap';

const employeeUrl = import.meta.env.VITE_EMPLOYEE_API_URL?.trim().replace(/\/+$/, '')
  || (import.meta.env.DEV ? 'http://localhost:8000/employee' : '/employee');

const fields = [
  { name: 'name', label: 'Name', type: 'text' },
  { name: 'email', label: 'Email', type: 'email' },
  { name: 'number', label: 'Number', type: 'tel' },
  { name: 'nic', label: 'NIC', type: 'text' },
  { name: 'address', label: 'Address', type: 'text' },
];

const actions = {
  add: { method: 'POST', notice: 'Employee added.' },
  edit: { method: 'PUT', notice: 'Employee updated.' },
  delete: { method: 'DELETE', notice: 'Employee deleted.' },
};

const dialogTitles = {
  add: 'Add New Employee',
  edit: 'Edit Employee',
  view: 'View Employee Data',
  delete: 'Delete Employee',
};

function employeeFields(employee = {}) {
  return Object.fromEntries(fields.map(({ name }) => [name, String(employee[name] ?? '')]));
}

async function requestEmployees({ method = 'GET', id, body, signal }) {
  const url = id == null ? employeeUrl : `${employeeUrl}/${encodeURIComponent(id)}`;
  let response;
  try {
    response = await fetch(url, {
      method,
      signal,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new Error('Could not connect to the employee API.');
  }

  const result = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(result?.message || `Employee API returned HTTP ${response.status}.`);
  }
  if (response.status === 204 && method !== 'GET') return null;
  if (result?.status !== 'SUCCESS') {
    throw new Error(result?.message || 'The employee API returned an unexpected response.');
  }
  return result.data;
}

export default function Employee() {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [listVersion, setListVersion] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [form, setForm] = useState(employeeFields);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function loadEmployees() {
      try {
        const data = await requestEmployees({ signal: controller.signal });
        if (!Array.isArray(data) || data.some(employee => employee?._id == null || employee._id === '')) {
          throw new Error('The employee API returned an invalid employee list.');
        }
        if (!controller.signal.aborted) setEmployees(data);
      } catch (error) {
        if (!controller.signal.aborted) setListError(error.message);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadEmployees();
    return () => controller.abort();
  }, [listVersion]);

  function refreshList() {
    setListError('');
    setLoading(true);
    setListVersion(version => version + 1);
  }

  function openDialog(mode, employee) {
    setForm(employeeFields(employee));
    setFormError('');
    setDialog({ mode, employee });
  }

  function closeDialog() {
    if (!saving) setDialog(null);
  }

  async function saveEmployee(event) {
    event.preventDefault();
    if (saving || !dialog) return;

    const { mode, employee } = dialog;
    const action = actions[mode];
    if (!action) return;

    const original = employeeFields(employee);
    const body = mode === 'delete' ? undefined : Object.fromEntries(
      fields.map(({ name }) => [
        name,
        employee && form[name] === original[name] ? employee[name] ?? '' : form[name].trim(),
      ]),
    );
    if (mode === 'add' && (!body.name || !body.email)) {
      setFormError('Enter the employee name and email address.');
      return;
    }

    setSaving(true);
    setFormError('');
    setNotice('');
    try {
      await requestEmployees({ method: action.method, id: employee?._id, body });
      setDialog(null);
      setNotice(action.notice);
      refreshList();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setSaving(false);
    }
  }

  const mode = dialog?.mode;
  const editable = mode === 'add' || mode === 'edit';

  return (
    <main className="container py-4">
      <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-3">
        <h1 className="h3 mb-0">Employees</h1>
        <Button onClick={() => openDialog('add')} disabled={loading}>Add New Employee</Button>
      </div>
      {notice && <Alert variant="success" role="status">{notice}</Alert>}
      {listError && (
        <Alert variant="danger">
          <p className="mb-2">Could not load employees. {listError}</p>
          <Button variant="outline-danger" size="sm" onClick={refreshList}>Retry</Button>
        </Alert>
      )}
      {loading && <p role="status">Loading employees…</p>}
      {!loading && !listError && employees.length === 0 && <p>No employees found.</p>}
      {!loading && !listError && employees.length > 0 && (
        <div className="table-responsive">
          <table className="table table-striped table-hover table-bordered align-middle">
            <thead>
              <tr>
                {fields.map(({ name, label }) => <th key={name} scope="col">{label}</th>)}
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {employees.map(employee => (
                <tr key={employee._id}>
                  {fields.map(({ name }) => <td key={name}>{employee[name]}</td>)}
                  <td className="text-nowrap">
                    <Button size="sm" className="me-1" onClick={() => openDialog('view', employee)}>View</Button>
                    <Button size="sm" className="me-1" variant="warning" onClick={() => openDialog('edit', employee)}>Edit</Button>
                    <Button size="sm" variant="danger" onClick={() => openDialog('delete', employee)}>Delete</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal show={Boolean(dialog)} onHide={closeDialog} backdrop="static" keyboard={!saving} aria-labelledby="employee-dialog-title">
        <Form onSubmit={saveEmployee}>
          <Modal.Header closeButton={!saving}>
            <Modal.Title id="employee-dialog-title">{dialogTitles[mode]}</Modal.Title>
          </Modal.Header>
          <Modal.Body>
            {formError && <Alert variant="danger">{formError}</Alert>}
            {mode === 'delete' ? (
              <p className="mb-0">Delete the employee record for <strong>{dialog.employee.name}</strong>?</p>
            ) : (
              fields.map(({ name, label, type }) => (
                <Form.Group key={name} controlId={`employee-${name}`} className="mb-3">
                  <Form.Label>{label}</Form.Label>
                  <Form.Control
                    type={type}
                    value={form[name]}
                    readOnly={!editable}
                    disabled={saving}
                    required={mode === 'add' && (name === 'name' || name === 'email')}
                    onChange={event => setForm(previous => ({ ...previous, [name]: event.target.value }))}
                  />
                </Form.Group>
              ))
            )}
          </Modal.Body>
          <Modal.Footer>
            <Button variant="secondary" onClick={closeDialog} disabled={saving}>
              {mode === 'view' ? 'Close' : 'Cancel'}
            </Button>
            {editable && <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save Employee'}</Button>}
            {mode === 'delete' && (
              <Button type="submit" variant="danger" disabled={saving}>
                {saving ? 'Deleting…' : 'Delete Employee'}
              </Button>
            )}
          </Modal.Footer>
        </Form>
      </Modal>
    </main>
  );
}
