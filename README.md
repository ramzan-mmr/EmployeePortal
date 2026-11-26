# Employee Portal

React frontend for listing, viewing, adding, editing, and deleting employee records.

## Run locally

Use Node.js 22.13+ on the Node 22 line, Node 24, or Node 26 or newer.

```sh
npm ci
npm start
```

Open [http://localhost:3000](http://localhost:3000). The frontend expects the employee API at `http://localhost:8000/employee` in development. Start your API separately. If it runs on another URL, set `VITE_EMPLOYEE_API_URL` in `.env.local` and restart the development server.

```dotenv
VITE_EMPLOYEE_API_URL=http://localhost:8000/employee
```

## API contract

- `GET /employee` returns `{ "status": "SUCCESS", "data": [...] }`. Each employee has an `_id` and the fields `name`, `email`, `number`, `nic`, and `address`.
- `POST /employee` and `PUT /employee/:id` accept those five employee fields as JSON.
- `DELETE /employee/:id` deletes the selected record.
- Successful writes return `{ "status": "SUCCESS" }` or HTTP 204. Error responses can include a user-facing `message`.

The API must allow the frontend origin through CORS when deployed on a separate origin. Configure access to employee records and authorization for write operations on the API.

## Test and build

```sh
npm test
npm run build
```

Deploy the contents of `build/`. Production requests default to the same-origin path `/employee`. If the API is hosted separately, set `VITE_EMPLOYEE_API_URL` to its full HTTPS employee endpoint before running the build. Then use `npm run preview` to preview the production build locally.
