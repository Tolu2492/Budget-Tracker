import React, {useEffect, useMemo, useState} from 'react';
import {useNavigate} from 'react-router-dom';
import {api} from '../lib/api.js';
import {useActivityMonth} from '../state/ActivityMonth.jsx';

function money(value) {
  return new Intl.NumberFormat('en-US', {style: 'currency', currency: 'USD'}).format(Number(value || 0));
}

function monthLabel(month) {
  if (!month) {
    return '';
  }
  const parts = month.split('-');
  return new Date(Number(parts[0]), Number(parts[1]) - 1, 1).toLocaleDateString('en-US', {month: 'long', year: 'numeric'});
}

// Return the wallet icon used in the budget summary.
function WalletIcon() {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M4 7h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4"/><circle cx="15.5" cy="12" r="1"/></svg>;
}

// Display and manage the user monthly budgets.
export default function BudgetsPage() {
  // Create a navigation function for opening filtered transactions.
  const navigate = useNavigate();

  // Use the shared activity month selected across the application.
  const {month, setMonth} = useActivityMonth();

  // Store the budgets returned by the backend.
  const [items, setItems] = useState([]);

  // Store spending and usage information for each budget.
  const [usage, setUsage] = useState([]);

  // Store the available budget categories.
  const [categories, setCategories] = useState([]);

  // Store the selected category for a new budget.
  const [categoryId, setCategoryId] = useState('');

  // Store the entered monthly budget amount.
  const [amount, setAmount] = useState('');

  // Track whether budget information is currently loading.
  const [loading, setLoading] = useState(true);

  // Store an error message when an operation fails.
  const [err, setErr] = useState(null);

  // Load budgets, budget usage, and available categories from the backend.
  async function load() {
    setLoading(true);
    setErr(null);

    try {
      // Load all data needed by the page at the same time.
      const [budgetRows, usageRows, categoryRows] = await Promise.all([
        api.listBudgets(month),
        api.budgetUsage(month),
        api.listCategories(true),
      ]);

      // Store the returned page data.
      setItems(budgetRows);
      setUsage(usageRows);
      setCategories(categoryRows);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  // Reload budget information whenever the activity month changes.
  useEffect(function () {
    load();
  }, [month]);

  // Create a new budget for the selected month and category.
  async function addBudget(e) {
    e.preventDefault();
    setErr(null);
    try {
      await api.createBudget({month, category_id: categoryId, amount: Number(amount)});

      // Reload the page data after creating the budget.
      await load();

      // Clear the form after the budget is created.
      setCategoryId('');
      setAmount('');
    } catch (e) {
      setErr(e.message);
    }
  }

  async function del(id) {
    setErr(null);
    try {
      // Delete the selected budget from the backend.
      await api.deleteBudget(id);

      // Reload the page data after deleting the budget.
      await load();
    } catch (e) {
      setErr(e.message);
    }
  }

  // Open the transactions page filtered to a selected budget category.
  function openCategoryTransactions(id) {
    navigate('/transactions?categoryId=' + encodeURIComponent(id));
  }

  // Calculate the total amount budgeted for the selected month.
  const total = useMemo(function () {
    return items.reduce(function (sum, item) {
      return sum + Number(item.amount || 0);
    }, 0);
  }, [items]);

  // Calculate the total amount spent across all current budgets.
  const spent = useMemo(function () {
    return usage.reduce(function (sum, item) {
      return sum + Number(item.spent || 0);
    }, 0);
  }, [usage]);

  // Create a lookup table that connects each budget ID to its usage information.
  const usageById = useMemo(function () {
    const map = new Map();

    usage.forEach(function (row) {
      map.set(row.budget_id, row);
    });

    return map;
  }, [usage]);

  let overallPercent = 0;
  let averageBudget = 0;

  // Calculate total budget utilization when a budget exists.
  if (total > 0) {
    overallPercent = (spent / total) * 100;
  }
  // Calculate the average budget amount when at least one budget exists.
  if (items.length > 0) {
    averageBudget = total / items.length;
  }
  let errorContent = null;

  if (err) {
    errorContent = <div className="alert error">{err}</div>;
  }
  let budgetListContent = null;

  if (loading) {
    budgetListContent = (
      <div className="loading-card inline">
        <div className="loading-mark" />
        <span>Loading budgets…</span>
      </div>
    );
  } else {
    // Display an empty state when the user has no budgets for the month.
    let emptyState = null;

    if (items.length === 0) {
      emptyState = <div className="empty-state">No budgets yet. Create your first category limit to start tracking spending.</div>;
    }

    // Build the collection of budget cards.
    budgetListContent = (
      <div className="budget-card-grid">
        {emptyState}

        {items.map(function (budget, index) {
          // Find the spending information associated with this budget.
          const usageRow = usageById.get(budget.id);
          // Convert the budget amount into a number.
          const budgetAmount = Number(budget.amount || 0);
          // Set the initial spending values before usage data is applied.
          let spentAmount = 0;
          let remainingAmount = budgetAmount;
          let percent = 0;

          if (usageRow) {
            spentAmount = Number(usageRow.spent || 0);
            if (usageRow.remaining !== undefined && usageRow.remaining !== null) {
              remainingAmount = Number(usageRow.remaining);
            }
            percent = Math.round(Number(usageRow.usagePct || 0) * 100);
          }

          // Default the budget status to healthy.
          let state = 'healthy';
          let statusText = 'On track';

          // Warn the user when at least 80 percent of the budget has been used.
          if (percent >= 80) {
            state = 'warning';
            statusText = 'Watch spending';
          }
          // Mark the budget as over budget when usage reaches 100 percent.
          if (percent >= 100) {
            state = 'danger';
            statusText = 'Over budget';
          }
          // Render one interactive budget card.
          return (
            <article
              className="budget-tile budget-tile-link"
              key={budget.id}
              role="link"
              tabIndex={0}
              title={`View ${budget.category} transactions`}
              onClick={function () {
                openCategoryTransactions(budget.category_id);
              }}
              onKeyDown={function (e) {
                // Ignore keyboard events originating from controls inside the card.
                if (e.target !== e.currentTarget) {
                  return;
                }
                // Allow Enter or Space to open the category transactions.
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  openCategoryTransactions(budget.category_id);
                }
              }}
            >
              <div className="budget-tile-top">
                <div className={`category-avatar avatar-${(index % 5) + 1}`}>
                  {budget.category.slice(0, 1)}
                </div>

                <div className="budget-tile-heading">
                  <strong>{budget.category}</strong>
                  <span>{money(spentAmount)} spent</span>
                </div>

                <button
                  className="delete-icon-button"
                  onClick={function (e) {
                    e.stopPropagation();
                    del(budget.id);
                  }}
                  aria-label={`Delete ${budget.category} budget`}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                    <path d="M4 7h16"/>
                    <path d="M10 11v6"/>
                    <path d="M14 11v6"/>
                    <path d="m9 7 1-3h4l1 3"/>
                    <path d="m6 7 1 14h10l1-14"/>
                  </svg>
                </button>
              </div>

              <div className="budget-tile-values">
                <strong>{money(remainingAmount)}</strong>
                <span>left of {money(budgetAmount)}</span>
              </div>

              <div className="progress-track">
                <div
                  className={`progress-fill ${state}`}
                  style={{width: `${Math.min(percent, 100)}%`}}
                />
              </div>

              <div className="budget-tile-footer">
                <span>{percent}% used</span>
                <span className={`status-text ${state}`}>{statusText}</span>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  // Render the complete budgets page.
  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <span className="eyebrow">SPENDING PLAN</span>
          <h1>Budgets</h1>
          <p>Set monthly spending limits and see how much you have left in each category.</p>
        </div>

        <div className="header-actions">
          <label className="month-control">
            <span>Activity month</span>

            <input
              type="month"
              value={month}
              onChange={function (e) {
                setMonth(e.target.value);
              }}
            />
          </label>

          <button className="button secondary" onClick={load}>
            Refresh
          </button>
        </div>
      </header>

      {errorContent}

      <section className="budget-summary-strip">
        <div className="budget-summary-main">
          <div className="summary-icon">
            <WalletIcon />
          </div>

          <div>
            <span>Total monthly budget</span>
            <strong>{money(total)}</strong>
            <small>{monthLabel(month)}</small>
          </div>
        </div>

        <div className="summary-divider" />

        <div className="summary-stat">
          <span>Spent</span>
          <strong>{money(spent)}</strong>
        </div>

        <div className="summary-stat">
          <span>Remaining</span>
          <strong>{money(total - spent)}</strong>
        </div>

        <div className="summary-stat">
          <span>Utilized</span>
          <strong>{overallPercent.toFixed(0)}%</strong>
        </div>

        <div className="summary-stat">
          <span>Average limit</span>
          <strong>{money(averageBudget)}</strong>
        </div>
      </section>

      <section className="budget-page-grid">
        <div className="surface add-budget-surface">
          <div className="section-heading">
            <div>
              <span className="section-kicker">NEW CATEGORY</span>
              <h2>Create a budget</h2>
            </div>
          </div>

          <p className="surface-copy">Choose a category and set the amount you want to spend this month.</p>

          <form onSubmit={addBudget} className="stacked-form">
            <label className="field-label">
              Category

              <select
                className="form-input"
                value={categoryId}
                onChange={function (e) {
                  setCategoryId(e.target.value);
                }}
              >
                <option value="">Select a category</option>

                {categories.map(function (category) {
                  return (
                    <option value={category.id} key={category.id}>
                      {category.display_name}
                    </option>
                  );
                })}
              </select>
            </label>

            <label className="field-label">
              Monthly limit

              <div className="currency-input">
                <span>$</span>

                <input
                  value={amount}
                  onChange={function (e) {
                    setAmount(e.target.value);
                  }}
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                />
              </div>
            </label>

            <button className="button primary full" disabled={!categoryId || amount === ''}>
              Add budget
            </button>
          </form>

          <div className="info-note">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="9"/>
              <path d="M12 11v5"/>
              <path d="M12 8h.01"/>
            </svg>

            <span>Select any budget card to view the transactions that count toward that category.</span>
          </div>
        </div>

        <div className="surface budget-list-surface">
          <div className="section-heading">
            <div>
              <span className="section-kicker">CATEGORY LIMITS</span>
              <h2>{monthLabel(month)}</h2>
            </div>

            <span className="status-badge neutral">{items.length} budgets</span>
          </div>

          {budgetListContent}
        </div>
      </section>
    </div>
  );
}