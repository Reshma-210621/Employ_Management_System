
import { useEffect, useMemo, useState } from "react";
import api from "./api";
import Login from "./Login";
import "./App.css";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  department: "",
  position: "",
  salary: "",
  joining_date: "",
};

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(
    Boolean(localStorage.getItem("access"))
  );

  const [employees, setEmployees] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);

  const [search, setSearch] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [currentPage, setCurrentPage] = useState(1);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [activeView, setActiveView] = useState("dashboard");
  const [showForm, setShowForm] = useState(false);
  const [recentActivity, setRecentActivity] = useState([]);

  const itemsPerPage = 5;
  function addActivity(action, employeeName) {
  const newActivity = {
    id: Date.now(),
    action,
    employeeName,
    date: new Date().toLocaleString("en-IN"),
  };

  setRecentActivity((previous) =>
    [newActivity, ...previous].slice(0, 8)
  );
}

  // Load employees from Django API
  async function loadEmployees() {
    setLoading(true);
    setError("");

    try {
      const response = await api.get("employee/");
      const data = response.data;

      const employeeList = Array.isArray(data)
        ? data
        : Array.isArray(data.results)
          ? data.results
          : [];

      setEmployees(employeeList);
    } catch (err) {
      if (err.response?.status === 401) {
        setError("Your session has expired. Please login again.");

        localStorage.removeItem("access");
        localStorage.removeItem("refresh");

        setIsLoggedIn(false);
      } else {
        setError(
          err.response?.data?.detail ||
          "Unable to load employees. Check your Django server."
        );
      }
    } finally {
      setLoading(false);
    }
  }

  // Load employees after login
  useEffect(() => {
    if (isLoggedIn) {
      loadEmployees();
    }
  }, [isLoggedIn]);

  // Listen for automatic logout from API interceptor
  useEffect(() => {
    function handleAuthLogout() {
      localStorage.removeItem("access");
      localStorage.removeItem("refresh");
      setIsLoggedIn(false);
      setEmployees([]);
    }

    window.addEventListener("auth:logout", handleAuthLogout);

    return () => {
      window.removeEventListener("auth:logout", handleAuthLogout);
    };
  }, []);

  // Dashboard statistics
  const totalDepartments = useMemo(() => {
    return new Set(
      employees
        .map((employee) => employee.department)
        .filter(Boolean)
    ).size;
  }, [employees]);

  const totalPayroll = useMemo(() => {
    return employees.reduce(
      (total, employee) => total + (Number(employee.salary) || 0),
      0
    );
  }, [employees]);

// Calculate payroll department-wise
const payrollByDepartment = useMemo(() => {
  const departmentTotals = {};

  employees.forEach((employee) => {
    const department = employee.department || "Other";
    const salary = Number(employee.salary) || 0;

    departmentTotals[department] =
      (departmentTotals[department] || 0) + salary;
  });

  return Object.entries(departmentTotals)
    .map(([department, payroll]) => ({
      department,
      payroll,
    }))
    .sort((a, b) => b.payroll - a.payroll);
}, [employees]);

const maxDepartmentPayroll = Math.max(
  ...payrollByDepartment.map((item) => item.payroll),
  1
);


  const latestJoiningDate = useMemo(() => {
    const dates = employees
      .map((employee) => employee.joining_date)
      .filter(Boolean)
      .sort()
      .reverse();

    return dates[0] || "N/A";
  }, [employees]);
  // Calculate employee distribution department-wise
const departmentDistribution = useMemo(() => {
  const departmentCounts = {};

  employees.forEach((employee) => {
    const department = employee.department || "Other";

    departmentCounts[department] =
      (departmentCounts[department] || 0) + 1;
  });

  return Object.entries(departmentCounts)
    .map(([department, count]) => ({
      department,
      count,
      percentage: employees.length
        ? (count / employees.length) * 100
        : 0,
    }))
    .sort((a, b) => b.count - a.count);
}, [employees]);

  // Handle form input changes
  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  }

  // Add or update employee
  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setMessage("");

    const payload = {
      ...form,
      salary: Number(form.salary),
    };

    setSaving(true);

    try {
      if (editingId !== null) {
  await api.put(`employee/${editingId}/`, payload);
  setMessage("Employee updated successfully.");
  addActivity("Updated employee", form.name);
} else {
  await api.post("employee/", payload);
  setMessage("Employee added successfully.");
  addActivity("Added new employee", form.name);
}

      setForm(emptyForm);
      setEditingId(null);
      setShowForm(false);

      await loadEmployees();
    } catch (err) {
      const data = err.response?.data;

      if (data && typeof data === "object") {
        const details = Object.entries(data)
          .map(([field, value]) => {
            const errorMessage = Array.isArray(value)
              ? value.join(", ")
              : typeof value === "string"
                ? value
                : JSON.stringify(value);

            return `${field}: ${errorMessage}`;
          })
          .join(" | ");

        setError(details || "Unable to save employee.");
      } else {
        setError("Unable to save employee.");
      }
    } finally {
      setSaving(false);
    }
  }

  // Edit employee
  function handleEdit(employee) {
    setEditingId(employee.id);

    setForm({
      name: employee.name ?? "",
      email: employee.email ?? "",
      phone: employee.phone ?? "",
      department: employee.department ?? "",
      position: employee.position ?? "",
      salary: employee.salary ?? "",
      joining_date: employee.joining_date ?? "",
    });

    setShowForm(true);
    setActiveView("employees");
    setError("");
    setMessage("");
  }

  // Cancel editing
  function handleCancelEdit() {
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
  }

  // Delete employee
  async function handleDelete(id) {
    if (!window.confirm("Are you sure you want to delete this employee?")) {
      return;
    }

    setError("");
    setMessage("");

    try {
      const deletedEmployee = employees.find(
  (employee) => employee.id === id
);

await api.delete(`employee/${id}/`);

setMessage("Employee deleted successfully.");

addActivity(
  "Deleted employee",
  deletedEmployee?.name || "Employee"
);

await loadEmployees();
    } catch (err) {
      setError(
        err.response?.data?.detail || "Unable to delete employee."
      );
    }
  }

  // Logout
  function handleLogout() {
    localStorage.removeItem("access");
    localStorage.removeItem("refresh");

    setIsLoggedIn(false);
    setEmployees([]);
    setForm(emptyForm);
    setEditingId(null);
    setShowForm(false);
    setActiveView("dashboard");
    setMessage("");
    setError("");
  }

  // Department list for filter
  const departments = useMemo(() => {
    return [
      "All",
      ...new Set(
        employees
          .map((employee) => employee.department)
          .filter(Boolean)
      ),
    ];
  }, [employees]);

  // Search and department filtering
  const filteredEmployees = useMemo(() => {
    return employees.filter((employee) => {
      const searchText = search.toLowerCase();

      const matchesSearch =
        employee.name?.toLowerCase().includes(searchText) ||
        employee.email?.toLowerCase().includes(searchText) ||
        employee.department?.toLowerCase().includes(searchText);

      const matchesDepartment =
        departmentFilter === "All" ||
        employee.department === departmentFilter;

      return matchesSearch && matchesDepartment;
    });
  }, [employees, search, departmentFilter]);

  // Pagination
  const totalPages = Math.max(
    1,
    Math.ceil(filteredEmployees.length / itemsPerPage)
  );

  const safePage = Math.min(currentPage, totalPages);

  const paginatedEmployees = filteredEmployees.slice(
    (safePage - 1) * itemsPerPage,
    safePage * itemsPerPage
  );

  // Reset page when search or filter changes
  useEffect(() => {
    setCurrentPage(1);
  }, [search, departmentFilter]);

  // Show login screen when logged out
  if (!isLoggedIn) {
    return (
      <Login
        onLogin={() => {
          setError("");
          setIsLoggedIn(true);
        }}
      />
    );
  }

  return (
    <div className="app-shell">

      {/* Sidebar */}
      <aside className="sidebar">
        <h2>EmployPro</h2>
        <p className="sidebar-subtitle">Employee Management</p>

        <nav>
          <button
            className={
              activeView === "dashboard"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => setActiveView("dashboard")}
          >
            Dashboard
          </button>

          <button
            className={
              activeView === "employees"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => setActiveView("employees")}
          >
            Employees
          </button>
        </nav>

        <button className="logout-button" onClick={handleLogout}>
          Logout
        </button>
      </aside>

      {/* Main content */}
      <main className="main-content">

        
{/* Topbar */}
<header className="topbar">
  <div>
    <h1>
      {activeView === "dashboard"
        ? "Welcome back, Reshma!"
        : "Employee Management"}
    </h1>

    <p>
      {activeView === "dashboard"
        ? "Here's what's happening with your organization today."
        : "Manage your employee records efficiently."}
    </p>
  </div>

  <div className="topbar-right">
    <span className="current-date">
      {new Date().toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })}
    </span>

    <div className="avatar">R</div>
  </div>
</header>


        {/* Messages */}
        {error && <div className="alert error">{error}</div>}
        {message && <div className="alert success">{message}</div>}

        {/* Dashboard */}
        
{/* Dashboard */}
{activeView === "dashboard" && (
  <div className="dashboard-content">
  <>
    {/* Statistics Cards */}
    <section className="stats-grid">

      <div className="stat-card">
        <div className="stat-icon employees-icon">👥</div>
        <p>Total Employees</p>
        <h2>{employees.length}</h2>
        <span>Employees in organization</span>
      </div>

      <div className="stat-card">
        <div className="stat-icon departments-icon">🏢</div>
        <p>Total Departments</p>
        <h2>{totalDepartments}</h2>
        <span>Active departments</span>
      </div>

      <div className="stat-card">
        <div className="stat-icon payroll-icon">💰</div>
        <p>Total Monthly Payroll</p>
        <h2>₹{totalPayroll.toLocaleString("en-IN")}</h2>
        <span>Combined employee salaries</span>
      </div>

      <div className="stat-card">
        <div className="stat-icon date-icon">📅</div>
        <p>Latest Joining Date</p>
        <h2 className="date-value">{latestJoiningDate}</h2>
        <span>Most recent joining date</span>
      </div>

    </section>
    
    <div className="dashboard-analytics">
    {/* Payroll Chart */}
    <section className="panel payroll-panel">

      <div className="panel-heading">
        <div>
          <h2>Payroll by Department</h2>
          <p>Monthly salary distribution across departments.</p>
        </div>
      </div>

      {payrollByDepartment.length === 0 ? (
        <p className="empty-state">
          No payroll data available yet.
        </p>
      ) : (
        <div className="payroll-chart">

          {payrollByDepartment.map((item) => {
            const percentage =
              (item.payroll / maxDepartmentPayroll) * 100;

            return (
              <div className="payroll-item" key={item.department}>

                <div className="payroll-label">
                  <strong>{item.department}</strong>

                  <span>
                    ₹{item.payroll.toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="payroll-bar-track">
                  <div
                    className="payroll-bar-fill"
                    style={{ width: `${percentage}%` }}
                  />
                </div>

              </div>
            );
          })}

        </div>
      )}

    </section>

    
{/* Department Distribution */}
<section className="panel distribution-panel">
  <div className="panel-heading">
    <div>
      <h2>Department Distribution</h2>
      <p>Employee count across each department.</p>
    </div>
  </div>

  {departmentDistribution.length === 0 ? (
    <p className="empty-state">
      No department data available yet.
    </p>
  ) : (
    <div className="donut-chart-container">

      <div className="donut-chart">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={departmentDistribution}
              dataKey="count"
              nameKey="department"
              cx="50%"
              cy="50%"
              innerRadius="60%"
              outerRadius="85%"
              paddingAngle={4}
              cornerRadius={5}
            >
              {departmentDistribution.map((item, index) => (
                <Cell
                  key={item.department}
                  fill={[
                    "#4f46e5",
                    "#0d9488",
                    "#f59e0b",
                    "#ec4899",
                    "#3b82f6",
                    "#8b5cf6",
                  ][index % 6]}
                />
              ))}
            </Pie>

            <Tooltip />
          </PieChart>
        </ResponsiveContainer>
      </div>

      <div className="donut-legend">
        {departmentDistribution.map((item, index) => (
          <div className="legend-item" key={item.department}>
            <div className="legend-name">
              <span
                className="legend-dot"
                style={{
                  backgroundColor: [
                    "#4f46e5",
                    "#0d9488",
                    "#f59e0b",
                    "#ec4899",
                    "#3b82f6",
                    "#8b5cf6",
                  ][index % 6],
                }}
              />
              <strong>{item.department}</strong>
            </div>

            <div className="legend-value">
              <strong>{item.count}</strong>
              <span>{Math.round(item.percentage)}%</span>
            </div>
          </div>
        ))}
      </div>

    </div>
  )}
</section>

</div>
    <div className="dashboard-bottom">
    {/* Recent Employees */}
    <section className="panel">

      <div className="panel-heading">
        <div>
          <h2>Recent Employees</h2>
          <p>Latest employee records in your organization.</p>
        </div>

        <button
          className="primary-button"
          onClick={() => setActiveView("employees")}
        >
          View Employees
        </button>
      </div>

      {loading ? (
        <p>Loading employees...</p>
      ) : employees.length === 0 ? (
        <p className="empty-state">
          No employees added yet.
        </p>
      ) : (
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Department</th>
                <th>Position</th>
                <th>Email</th>
              </tr>
            </thead>

            <tbody>
              {employees.slice(0, 5).map((employee) => (
                <tr key={employee.id}>
                  <td>{employee.name}</td>
                  <td>{employee.department}</td>
                  <td>{employee.position}</td>
                  <td>{employee.email}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

    </section>
    
    {/* Recent Activity */}
<section className="panel">
  <div className="panel-heading">
    <div>
      <h2>Recent Activity</h2>
      <p>Latest employee management activities.</p>
    </div>
  </div>

  {recentActivity.length === 0 ? (
    <p className="empty-state">
      No recent activity. Add, edit or delete an employee to see activity here.
    </p>
  ) : (
    <div className="activity-list">
      {recentActivity.map((activity) => (
        <div className="activity-item" key={activity.id}>
          <div className="activity-dot" />

          <div className="activity-details">
            <strong>{activity.action}</strong>
            <p>{activity.employeeName}</p>
            <span>{activity.date}</span>
          </div>
        </div>
      ))}
    </div>
  )}
</section>
</div>
  </>
  </div>
)}


        {/* Employees page */}
        {activeView === "employees" && (
          <>
            <section className="panel">
              <div className="panel-heading">
                <div>
                  <h2>
                    {editingId ? "Edit Employee" : "Employee Records"}
                  </h2>

                  <p>
                    Add, update, search and manage employee details.
                  </p>
                </div>

                <button
                  className="primary-button"
                  onClick={() => {
                    if (showForm) {
                      handleCancelEdit();
                    } else {
                      setForm(emptyForm);
                      setEditingId(null);
                      setShowForm(true);
                    }
                  }}
                >
                  {showForm ? "Close Form" : "Add Employee"}
                </button>
              </div>

              {showForm && (
                <form onSubmit={handleSubmit}>
                  <div className="form-grid">

                    <input
                      name="name"
                      placeholder="Full name"
                      value={form.name}
                      onChange={handleChange}
                      required
                    />

                    <input
                      name="email"
                      type="email"
                      placeholder="Email"
                      value={form.email}
                      onChange={handleChange}
                      required
                    />

                    <input
                      name="phone"
                      placeholder="Phone"
                      value={form.phone}
                      onChange={handleChange}
                    />

                    <input
                      name="department"
                      placeholder="Department"
                      value={form.department}
                      onChange={handleChange}
                      required
                    />

                    <input
                      name="position"
                      placeholder="Position"
                      value={form.position}
                      onChange={handleChange}
                      required
                    />

                    <input
                      name="salary"
                      type="number"
                      placeholder="Salary"
                      value={form.salary}
                      onChange={handleChange}
                      required
                    />

                    <input
                      name="joining_date"
                      type="date"
                      value={form.joining_date}
                      onChange={handleChange}
                      required
                    />

                  </div>

                  <div className="form-actions">
                    <button
                      type="submit"
                      className="primary-button"
                      disabled={saving}
                    >
                      {saving
                        ? "Saving..."
                        : editingId
                          ? "Update Employee"
                          : "Save Employee"}
                    </button>

                    <button
                      type="button"
                      className="secondary-button"
                      onClick={handleCancelEdit}
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
            </section>

            {/* Employee table */}
            <section className="panel">

              <div className="toolbar">
                <input
                  type="text"
                  placeholder="Search by name, email or department..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />

                <select
                  value={departmentFilter}
                  onChange={(event) =>
                    setDepartmentFilter(event.target.value)
                  }
                >
                  {departments.map((department) => (
                    <option key={department} value={department}>
                      {department}
                    </option>
                  ))}
                </select>
              </div>

              {loading ? (
                <p>Loading employees...</p>
              ) : paginatedEmployees.length === 0 ? (
                <p className="empty-state">
                  No matching employees found.
                </p>
              ) : (
                <>
                  <div className="table-wrapper">
                    <table>
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Email</th>
                          <th>Department</th>
                          <th>Position</th>
                          <th>Salary</th>
                          <th>Joining Date</th>
                          <th>Actions</th>
                        </tr>
                      </thead>

                      <tbody>
                        {paginatedEmployees.map((employee) => (
                          <tr key={employee.id}>
                            <td>{employee.name}</td>
                            <td>{employee.email}</td>

                            <td>
                              <span className="department-badge">
                                {employee.department}
                              </span>
                            </td>

                            <td>{employee.position}</td>

                            <td>
                              ₹{Number(employee.salary).toLocaleString("en-IN")}
                            </td>

                            <td>{employee.joining_date}</td>

                            <td>
                              <div className="action-buttons">
                                <button
                                  className="edit-button"
                                  onClick={() => handleEdit(employee)}
                                >
                                  Edit
                                </button>

                                <button
                                  className="delete-button"
                                  onClick={() => handleDelete(employee.id)}
                                >
                                  Delete
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="pagination">
                    <button
                      disabled={safePage === 1}
                      onClick={() => setCurrentPage(safePage - 1)}
                    >
                      Previous
                    </button>

                    <span>
                      Page {safePage} of {totalPages}
                    </span>

                    <button
                      disabled={safePage === totalPages}
                      onClick={() => setCurrentPage(safePage + 1)}
                    >
                      Next
                    </button>
                  </div>
                </>
              )}
            </section>
          </>
        )}

        <footer className="footer">
          Employee Management System
        </footer>

      </main>
    </div>
  );
}

export default App;
