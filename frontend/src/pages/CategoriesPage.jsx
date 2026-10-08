import React, {useEffect, useMemo, useState} from 'react';
import {api} from '../lib/api.js';

// Convert an internal category kind into a user facing label.
function kindLabel(kind) {
  if (kind === 'expense') {
    return 'Spending';
  }

  if (kind === 'income') {
    return 'Income';
  }

  if (kind === 'transfer') {
    return 'Transfer';
  }

  return kind;
}

// Display categories and merchant categorization rules.
export default function CategoriesPage() {
  const [categories, setCategories] = useState([]);
  const [overrides, setOverrides] = useState([]);
  const [merchant, setMerchant] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState(null);
  const [notice, setNotice] = useState(null);

  // Load categories and merchant rules from the backend.
  async function load() {
    setLoading(true);
    setErr(null);

    try {
      // Load categories and merchant rules at the same time.
      const [categoryRows, overrideRows] = await Promise.all([
        api.listCategories(false),
        api.listMerchantOverrides(),
      ]);

      setCategories(categoryRows);
      setOverrides(overrideRows);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  // Load page data and listen for category updates from other parts of the app.
  useEffect(function () {
    load();
    function onUpdated() {
      load();
    }

    window.addEventListener('categories:updated', onUpdated);

    // Remove the event listener when the component is unmounted.
    return function () {
      window.removeEventListener('categories:updated', onUpdated);
    };
  }, []);

  // Create or update a merchant categorization rule.
  async function addRule(e) {
    e.preventDefault();

    if (!merchant.trim() || !categoryId) {
      return;
    }

    setSaving(true);
    setErr(null);
    setNotice(null);

    try {
      // Save the merchant rule through the backend.
      await api.createMerchantOverride(merchant.trim(), categoryId);
      setNotice(`Saved a category rule for ${merchant.trim()}.`);

      // Clear the form after saving.
      setMerchant('');
      setCategoryId('');
      await load();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  }

  // Delete an existing merchant rule.
  async function deleteRule(id) {
    setErr(null);
    setNotice(null);

    try {
      // Delete the selected rule from the backend.
      await api.deleteMerchantOverride(id);
      setNotice('Merchant rule removed. Existing transactions keep their current category until you change or re-sync them.');
      await load();
    } catch (e) {
      setErr(e.message);
    }
  }

  // Group categories by expense, income, and transfer type.
  const grouped = useMemo(function () {
    const groups = {
      expense: [],
      income: [],
      transfer: [],
    };

    categories.forEach(function (category) {
      // Create a group dynamically if an unexpected category kind appears.
      if (!groups[category.kind]) {
        groups[category.kind] = [];
      }
      groups[category.kind].push(category);
    });

    return groups;
  }, [categories]);
  let errorContent = null;

  if (err) {
    errorContent = <div className="alert error">{err}</div>;
  }

  // Build the success message when a notice exists.
  let noticeContent = null;

  if (notice) {
    noticeContent = <div className="alert success">{notice}</div>;
  }

  // Build the category list based on the current loading state.
  let categoryListContent = null;

  if (loading) {
    categoryListContent = (
      <div className="loading-card inline">
        <div className="loading-mark" />
        <span>Loading categories…</span>
      </div>
    );
  } else {
    // Render each group of master categories.
    categoryListContent = (
      <div className="master-category-groups">
        {['expense', 'income', 'transfer'].map(function (kind) {
          let groupCount = 0;

          if (grouped[kind]) {
            groupCount = grouped[kind].length;
          }

          return (
            <div className="master-category-group" key={kind}>
              <div className="master-category-group-title">
                <strong>{kindLabel(kind)}</strong>
                <span>{groupCount}</span>
              </div>

              <div className="master-category-list">
                {(grouped[kind] || []).map(function (category) {
                  // Set the category badge based on whether it can be budgeted.
                  let budgetChipClass = 'category-budget-chip';
                  let budgetChipLabel = 'Activity only';

                  if (category.budgetable) {
                    budgetChipClass += ' budgetable';
                    budgetChipLabel = 'Budget category';
                  }

                  return (
                    <div className="master-category-row" key={category.id}>
                      <div className={`category-mini-icon category-kind-${category.kind}`}>
                        {category.display_name.slice(0, 1)}
                      </div>

                      <div>
                        <strong>{category.display_name}</strong>
                        <span>{category.description}</span>
                      </div>

                      <span className={budgetChipClass}>{budgetChipLabel}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  // Change the submit button text while a rule is being saved.
  let saveButtonText = 'Save merchant rule';

  if (saving) {
    saveButtonText = 'Saving…';
  }
  let merchantRulesContent = null;

  if (overrides.length === 0) {
    merchantRulesContent = (
      <div className="empty-state">
        No merchant rules yet. Create one here to automatically categorize future transactions from a merchant.
      </div>
    );
  } else {
    merchantRulesContent = (
      <div className="merchant-rule-list">
        {overrides.map(function (rule) {
          return (
            <div className="merchant-rule-row" key={rule.id}>
              <div className="merchant-rule-avatar">
                {rule.merchant_label.slice(0, 1).toUpperCase()}
              </div>

              <div className="merchant-rule-meta">
                <strong>{rule.merchant_label}</strong>
                <span>Always categorize as {rule.category}</span>
              </div>

              <button
                className="row-action"
                onClick={function () {
                  deleteRule(rule.id);
                }}
                aria-label={`Delete rule for ${rule.merchant_label}`}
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
          );
        })}
      </div>
    );
  }

  // Render the categories and merchant rules page.
  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <span className="eyebrow">ORGANIZE SPENDING</span>
          <h1>Categories & rules</h1>
          <p>Review your spending categories and automate how recurring merchants are organized.</p>
        </div>

        <div className="header-actions">
          <button className="button secondary" onClick={load}>
            Refresh
          </button>
        </div>
      </header>

      {errorContent}
      {noticeContent}

      <section className="category-page-grid">
        <div className="surface category-list-surface">
          <div className="section-heading">
            <div>
              <span className="section-kicker">CATEGORIES</span>
              <h2>Your category list</h2>
            </div>

            <span className="status-badge neutral">
              {categories.length} categories
            </span>
          </div>

          {categoryListContent}
        </div>

        <div className="page-stack compact-stack">
          <div className="surface">
            <div className="section-heading">
              <div>
                <span className="section-kicker">AUTOMATION</span>
                <h2>Create a merchant rule</h2>
              </div>
            </div>

            <p className="surface-copy">
              Automatically place future transactions from a merchant into the category you choose.
            </p>

            <form className="stacked-form" onSubmit={addRule}>
              <label className="field-label">
                Merchant

                <input
                  className="form-input"
                  value={merchant}
                  onChange={function (e) {
                    setMerchant(e.target.value);
                  }}
                  placeholder="e.g. Walmart"
                  maxLength={160}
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

              <button
                className="button primary full"
                disabled={saving || !merchant.trim() || !categoryId}
              >
                {saveButtonText}
              </button>
            </form>
          </div>

          <div className="surface merchant-rules-surface">
            <div className="section-heading">
              <div>
                <span className="section-kicker">SAVED RULES</span>
                <h2>Merchant rules</h2>
              </div>

              <span className="status-badge neutral">{overrides.length}</span>
            </div>

            {merchantRulesContent}
          </div>
        </div>
      </section>
    </div>
  );
}