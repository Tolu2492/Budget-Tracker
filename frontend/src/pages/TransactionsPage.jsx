import React, {useEffect, useMemo, useState} from 'react';
import {useSearchParams} from 'react-router-dom';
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

function formatTransactionDate(value) {
  if (!value) {
    return '';
  }
  const parts = value.split('-');
  return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])).toLocaleDateString('en-US', {month: 'short', day: 'numeric'});
}

// Convert an internal category source into user facing text.
function classificationLabel(source) {
  const labels = {
    manual: 'Selected by you',
    user_override: 'Changed by you',
    merchant_override: 'Merchant rule',
    plaid_detailed: 'Auto-categorized',
    plaid_primary: 'Auto-categorized',
    fallback: 'Auto-categorized',
    demo: 'Auto-categorized',
  };

  return labels[source] || 'Auto-categorized';
}

// Convert a transaction source into user facing text.
function sourceLabel(source) {
  if (source === 'plaid') {
    return 'Bank';
  }

  return 'Manual';
}

// Display the first letter of a transaction category.
function TransactionIcon({category}) {
  return <span>{String(category || '?').slice(0, 1).toUpperCase()}</span>;
}

// Build grouped category options for transaction forms and filters.
function CategoryOptions({categories, includeBlank = false, blankLabel = 'Select a category'}) {
  const expense = categories.filter(function (category) {
    return category.kind === 'expense';
  });

  const nonBudget = categories.filter(function (category) {
    return category.kind !== 'expense';
  });

  let blankOption = null;

  if (includeBlank) {
    blankOption = <option value="">{blankLabel}</option>;
  }

  return (
    <>
      {blankOption}

      <optgroup label="Spending">
        {expense.map(function (category) {
          return <option key={category.id} value={category.id}>{category.display_name}</option>;
        })}
      </optgroup>

      <optgroup label="Non-budget activity">
        {nonBudget.map(function (category) {
          return <option key={category.id} value={category.id}>{category.display_name}</option>;
        })}
      </optgroup>
    </>
  );
}

// Return the three dot icon used for transaction row actions.
function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <circle cx="5" cy="12" r="1.6" />
      <circle cx="12" cy="12" r="1.6" />
      <circle cx="19" cy="12" r="1.6" />
    </svg>
  );
}

// Display and manage the user's transaction history.
export default function TransactionsPage() {
  const {month, setMonth} = useActivityMonth();
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryIdFilter = searchParams.get('categoryId') || '';
  const [categories, setCategories] = useState([]);
  const [data, setData] = useState({total: 0, items: [], limit: 10, offset: 0});
  const [cashFlow, setCashFlow] = useState({expenses: 0, income: 0, transfers: 0});
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const [notice, setNotice] = useState(null);
  const [date, setDate] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [totalMonthSpent, setTotalMonthSpent] = useState(0);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [editingCategoryId, setEditingCategoryId] = useState(null);
  const [draftCategoryId, setDraftCategoryId] = useState('');

  // Create a lookup table for finding category information by ID.
  const categoryById = useMemo(function () {
    const map = new Map();
    categories.forEach(function (category) {
      map.set(category.id, category);
    });
    return map;
  }, [categories]);

  // Retrieve information for the currently selected category filter.
  const categoryFilter = categoryById.get(categoryIdFilter) || null;

  // Load one page of transactions from the backend.
  async function load(offset = 0) {
    setLoading(true);
    setErr(null);
    try {
      // Request transactions using the current month, category, and pagination settings.
      const response = await api.listTransactions({month, categoryId: categoryIdFilter || undefined, limit: 10, offset});
      setData(response);
      return response;
    } catch (e) {
      setErr(e.message);

      return null;
    } finally {
      setLoading(false);
    }
  }

  // Load monthly spending and cash flow summary information.
  async function loadSummaries() {
    try {
      const [rows, flow] = await Promise.all([api.categorySpending(month), api.cashFlow(month)]);
      let sum = 0;

      // Total either all spending or only spending in the selected category.
      rows.forEach(function (row) {
        if (!categoryIdFilter || row.category_id === categoryIdFilter) {
          sum += Number(row.total || 0);
        }
      });

      setTotalMonthSpent(sum);
      setCashFlow(flow);
    } catch {
      setTotalMonthSpent(0);
      setCashFlow({expenses: 0, income: 0, transfers: 0});
    }
  }

  async function loadCategories() {
    try {
      const rows = await api.listCategories(false);

      setCategories(rows);
    } catch (e) {
      setErr(e.message);
    }
  }

  useEffect(function () {
    loadCategories();
  }, []);

  // Close transaction action menus when the user clicks elsewhere.
  useEffect(function () {
    function closeRowMenu(event) {
      if (!event.target.closest('.row-menu-wrap')) {
        setOpenMenuId(null);
      }
    }

    document.addEventListener('click', closeRowMenu);

    // Remove the document listener when the page is unmounted.
    return function () {
      document.removeEventListener('click', closeRowMenu);
    };
  }, []);

  // Reload transaction data when the month or category filter changes.
  useEffect(function () {
    setOpenMenuId(null);
    setEditingCategoryId(null);
    load(0);
    loadSummaries();
  }, [month, categoryIdFilter]);

  // Create a new manually entered transaction.
  async function addTx(e) {
    e.preventDefault();
    setErr(null);
    setNotice(null);

    // Stop when any required transaction field is missing.
    if (!date || !name.trim() || !categoryId || amount === '') {
      return;
    }

    try {
      await api.createTransaction({date, name: name.trim(), category_id: categoryId, amount: Number(amount)});
      await load(0);
      await loadSummaries();

      setDate('');
      setName('');
      setCategoryId('');
      setAmount('');
    } catch (e) {
      setErr(e.message);
    }
  }

  // Delete an existing transaction.
  async function del(id) {
    setErr(null);
    setOpenMenuId(null);

    try {
      // Delete the selected transaction.
      await api.deleteTransaction(id);
      const response = await load(data.offset);

      // Move back one page if deleting the final item leaves the current page empty.
      if (response && response.items.length === 0 && response.total > 0 && data.offset > 0) {
        await load(Math.max(0, data.offset - data.limit));
      }

      // Refresh spending summaries after the deletion.
      await loadSummaries();
    } catch (e) {
      setErr(e.message);
    }
  }

  // Begin editing the category assigned to a transaction.
  function beginCategoryEdit(transaction) {
    setOpenMenuId(null);
    setEditingCategoryId(transaction.id);
    setDraftCategoryId(transaction.category_id);
  }

  // Close the category editor without saving changes.
  function cancelCategoryEdit() {
    setEditingCategoryId(null);
    setDraftCategoryId('');
  }

  // Save a new category for an existing transaction.
  async function saveCategory(transaction) {
    if (!draftCategoryId || draftCategoryId === transaction.category_id) {
      cancelCategoryEdit();
      return;
    }

    setErr(null);
    setNotice(null);

    try {
      // Save the user category change.
      await api.updateTransactionCategory(transaction.id, draftCategoryId);
      setNotice(`Updated ${transaction.name}.`);
      cancelCategoryEdit();

      // Reload the current transaction page after the category change.
      const response = await load(data.offset);

      // Move back a page if the category filter causes the current page to become empty.
      if (response && response.items.length === 0 && response.total > 0 && data.offset > 0) {
        await load(Math.max(0, data.offset - data.limit));
      }
      await loadSummaries();
    } catch (e) {
      setErr(e.message);
    }
  }

  // Apply or clear the category filter in the URL.
  function applyCategoryFilter(nextCategoryId) {
    if (nextCategoryId) {
      setSearchParams({categoryId: nextCategoryId});
    } else {
      setSearchParams({});
    }
  }

  // Determine whether previous and next transaction pages are available.
  const canPrev = data.offset > 0;
  const canNext = data.offset + data.limit < data.total;

  let currentPage = 1;
  let totalPages = 1;
  let rangeStart = 0;
  let rangeEnd = 0;

  // Calculate the current page and total number of pages.
  if (data.limit > 0) {
    currentPage = Math.floor(data.offset / data.limit) + 1;
    totalPages = Math.max(1, Math.ceil(data.total / data.limit));
  }

  // Calculate the visible transaction range.
  if (data.total > 0) {
    rangeStart = data.offset + 1;
    rangeEnd = data.offset + data.items.length;
  }

  // Determine whether all required manual transaction fields are complete.
  const manualEntryReady = Boolean(date && name.trim() && categoryId && amount !== '');

  // Set the default labels used by the transaction summary cards.
  let spendingSummaryLabel = 'Expense spending';
  let transactionCountLabel = 'Recorded this month';

  // Adjust summary labels when transactions are filtered by category.
  if (categoryFilter) {
    spendingSummaryLabel = `${categoryFilter.display_name} spending`;
    transactionCountLabel = 'In this category';
  }

  let alertContent = null;
  if (err) {
    alertContent = <div className="alert error">{err}</div>;
  }

  let noticeContent = null;
  if (notice) {
    noticeContent = <div className="alert success">{notice}</div>;
  }

  // Build pagination controls when more than ten transactions exist.
  let paginationContent = null;

  if (data.total > 10) {
    paginationContent = (
      <div className="pagination-bar">
        <span>Showing {rangeStart}–{rangeEnd} of {data.total}</span>
        <div className="pagination-controls">
          <button
            className="button secondary compact"
            disabled={!canPrev}
            onClick={function () {
              load(Math.max(0, data.offset - data.limit));
            }}
          >
            Previous
          </button>
          <span>Page {currentPage} of {totalPages}</span>
          <button
            className="button secondary compact"
            disabled={!canNext}
            onClick={function () {
              load(data.offset + data.limit);
            }}
          >
            Next
          </button>
        </div>
      </div>
    );
  }

  // Build the transaction table based on the current loading state.
  let transactionHistoryContent = null;

  if (loading) {
    transactionHistoryContent = (
      <div className="loading-card inline">
        <div className="loading-mark" />
        <span>Loading transactions…</span>
      </div>
    );
  } else if (data.items.length === 0) {
    transactionHistoryContent = (
      <div className="empty-state">
        No transactions yet for this month. Add one manually or connect a bank to start tracking activity.
      </div>
    );
  } else {
    // Build the transaction table and pagination controls.
    transactionHistoryContent = (
      <>
        <div className="transaction-table-wrap">
          <table className="finance-table category-aware-table">
            <thead>
              <tr>
                <th>Transaction</th>
                <th>Category</th>
                <th>Date</th>
                <th>Added via</th>
                <th className="amount-column">Amount</th>
                <th><span className="sr-only">Actions</span></th>
              </tr>
            </thead>

            <tbody>
              {data.items.map(function (transaction, index) {
                const amountValue = Number(transaction.amount || 0);
                const inflow = amountValue < 0;
                const isEditing = editingCategoryId === transaction.id;
                const menuOpen = openMenuId === transaction.id;

                // Set the default transaction subtitle.
                let transactionSubtitle = 'Money out';

                if (inflow) {
                  transactionSubtitle = 'Money in / credit';
                }

                // Use the transaction name when it differs from the merchant name.
                if (transaction.merchant_name && transaction.name !== transaction.merchant_name) {
                  transactionSubtitle = transaction.name;
                }

                // Display the current category and how it was assigned.
                let categoryContent = (
                  <div className="category-display">
                    <span className="category-chip">{transaction.category}</span>
                    <span className="category-source-label">{classificationLabel(transaction.category_source)}</span>
                  </div>
                );

                // Replace the category display with an editor when requested.
                if (isEditing) {
                  categoryContent = (
                    <div className="inline-category-edit">
                      <select
                        className="category-edit-select"
                        value={draftCategoryId}
                        onChange={function (e) {
                          setDraftCategoryId(e.target.value);
                        }}
                        autoFocus
                      >
                        <CategoryOptions categories={categories} />
                      </select>

                      <div className="inline-edit-actions">
                        <button
                          type="button"
                          className="text-button"
                          onClick={function () {
                            saveCategory(transaction);
                          }}
                        >
                          Save
                        </button>

                        <button
                          type="button"
                          className="text-button muted"
                          onClick={cancelCategoryEdit}
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  );
                }
                let sourceChipClass = 'source-chip';
                if (transaction.source === 'plaid') {
                  sourceChipClass += ' plaid';
                }

                let amountClass = 'amount-column transaction-amount';
                if (inflow) {
                  amountClass += ' credit';
                }

                let rowMenuClass = 'row-menu';
                if (index >= data.items.length - 2) {
                  rowMenuClass += ' open-up';
                }
                let rowMenuContent = null;

                if (menuOpen) {
                  rowMenuContent = (
                    <div className={rowMenuClass}>
                      <button
                        type="button"
                        onClick={function () {
                          beginCategoryEdit(transaction);
                        }}
                      >
                        Change category
                      </button>
                      <button
                        type="button"
                        className="danger"
                        onClick={function () {
                          del(transaction.id);
                        }}
                      >
                        Delete transaction
                      </button>
                    </div>
                  );
                }

                // Open or close the transaction actions menu.
                function toggleRowMenu() {
                  if (menuOpen) {
                    setOpenMenuId(null);
                  } else {
                    setOpenMenuId(transaction.id);
                  }
                }

                // Render one transaction row.
                return (
                  <tr key={transaction.id}>
                    <td>
                      <div className="transaction-name-cell">
                        <div className={`transaction-avatar avatar-${(index % 5) + 1}`}>
                          <TransactionIcon category={transaction.category} />
                        </div>

                        <div>
                          <strong>{transaction.merchant_name || transaction.name}</strong>
                          <span>{transactionSubtitle}</span>
                        </div>
                      </div>
                    </td>
                    <td>{categoryContent}</td>
                    <td className="table-muted">
                      {formatTransactionDate(transaction.date)}
                    </td>
                    <td>
                      <span className={sourceChipClass}>
                        {sourceLabel(transaction.source)}
                      </span>
                    </td>
                    <td className={amountClass}>
                      {money(amountValue)}
                    </td>
                    <td className="transaction-actions-cell">
                      <div className="row-menu-wrap">
                        <button
                          type="button"
                          className="row-menu-button"
                          aria-label={`Actions for ${transaction.name}`}
                          aria-expanded={menuOpen}
                          onClick={toggleRowMenu}
                        >
                          <MoreIcon />
                        </button>
                        {rowMenuContent}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {paginationContent}
      </>
    );
  }

  // Render the complete transactions page.
  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <span className="eyebrow">ACTIVITY</span>
          <h1>Transactions</h1>
          <p>Review your activity, filter spending, and keep each purchase organized.</p>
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
          <button
            className="button secondary"
            onClick={function () {
              load(0);
              loadSummaries();
            }}
          >
            Refresh
          </button>
        </div>
      </header>
      {alertContent}
      {noticeContent}
      <section className="transaction-summary-grid four">
        <div className="transaction-summary-card">
          <span>{spendingSummaryLabel}</span>
          <strong>{money(totalMonthSpent)}</strong>
          <small>{monthLabel(month)}</small>
        </div>
        <div className="transaction-summary-card">
          <span>Income</span>
          <strong>{money(cashFlow.income)}</strong>
          <small>Non-budget inflows</small>
        </div>
        <div className="transaction-summary-card">
          <span>Transfers</span>
          <strong>{money(cashFlow.transfers)}</strong>
          <small>Excluded from spending</small>
        </div>
        <div className="transaction-summary-card">
          <span>Transactions</span>
          <strong>{data.total}</strong>
          <small>{transactionCountLabel}</small>
        </div>
      </section>
      <section className="transaction-layout">
        <div className="surface add-transaction-surface">
          <div className="section-heading">
            <div>
              <span className="section-kicker">MANUAL ENTRY</span>
              <h2>Add transaction</h2>
            </div>
          </div>
          <form onSubmit={addTx} className="stacked-form">
            <label className="field-label">
              Date
              <input
                className="form-input"
                type="date"
                value={date}
                onChange={function (e) {
                  setDate(e.target.value);
                }}
              />
            </label>
            <label className="field-label">
              Merchant or description
              <input
                className="form-input"
                value={name}
                onChange={function (e) {
                  setName(e.target.value);
                }}
                placeholder="Merchant or description"
              />
            </label>
            <label className="field-label">
              Category
              <select
                className="form-input"
                value={categoryId}
                onChange={function (e) {
                  setCategoryId(e.target.value);
                }}
              >
                <CategoryOptions categories={categories} includeBlank />
              </select>
            </label>
            <label className="field-label">
              Amount
              <div className="currency-input">
                <span>$</span>
                <input
                  value={amount}
                  onChange={function (e) {
                    setAmount(e.target.value);
                  }}
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                />
              </div>
            </label>
            <button className="button primary full" disabled={!manualEntryReady}>
              Add transaction
            </button>
          </form>
          <div className="info-note">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="12" cy="12" r="9"/>
              <path d="M12 11v5"/>
              <path d="M12 8h.01"/>
            </svg>
            <span>
              Positive amounts are money out. Use a negative amount for money in, such as income or a refund. Income and transfers stay visible but do not count against budgets.
            </span>
          </div>
        </div>
        <div className="surface transaction-list-surface">
          <div className="section-heading transaction-heading">
            <div>
              <span className="section-kicker">TRANSACTION HISTORY</span>
              <h2>{monthLabel(month)}</h2>
            </div>
            <div className="transaction-toolbar">
              <label className="table-filter-control">
                <span>Category</span>
                <select
                  value={categoryIdFilter}
                  onChange={function (e) {
                    applyCategoryFilter(e.target.value);
                  }}
                >
                  <option value="">All categories</option>
                  <CategoryOptions categories={categories} />
                </select>
              </label>
              <span className="status-badge neutral">{data.total} entries</span>
            </div>
          </div>
          {transactionHistoryContent}
        </div>
      </section>
    </div>
  );
}