import React, {useEffect, useMemo, useRef, useState} from 'react';
import {api} from '../lib/api.js';
import {useActivityMonth} from '../state/ActivityMonth.jsx';

const CATEGORY_COLORS = ['#5b7cfa', '#16a085', '#a06cd5', '#e69045', '#e05f65', '#4da3b8', '#8c9aa9'];

function money(value) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
  }).format(Number(value || 0));
}

function monthLabel(month) {
  if (!month) {
    return '';
  }

  const parts = month.split('-');
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
  return date.toLocaleDateString('en-US', {month: 'long', year: 'numeric'});
}

function shortMonth(month) {
  if (!month) {
    return '';
  }
  const parts = month.split('-');
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, 1);
  return date.toLocaleDateString('en-US', {month: 'short'});
}

// Return the icon associated with a dashboard metric.
function MetricIcon({type}) {
  const props = {viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round'};

  // Return the wallet icon for monthly budget information.
  if (type === 'wallet') {
    return <svg {...props}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6.5A2.5 2.5 0 0 1 4 18.5z"/><path d="M4 7h13a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4"/><circle cx="15.5" cy="12" r="1"/></svg>;
  }

  // Return the spending icon for monthly expense information.
  if (type === 'spend') {
    return <svg {...props}><path d="M12 3v18"/><path d="M17 7.5c0-1.9-2-3.5-5-3.5S7 5.3 7 7s1.5 2.5 5 3.3 5 1.9 5 4.1S15 18 12 18s-5-1.6-5-3.5"/></svg>;
  }

  // Return the remaining-budget icon.
  if (type === 'remaining') {
    return <svg {...props}><circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.2 2.2 4.8-5"/></svg>;
  }

  // Return the default chart icon.
  return <svg {...props}><path d="M4 18V9"/><path d="M10 18V4"/><path d="M16 18v-6"/><path d="M22 18V7"/></svg>;
}

// Display one summary metric at the top of the dashboard.
function StatCard({label, value, meta, icon, tone = 'blue'}) {
  return (
    <div className="metric-card">
      <div className={`metric-icon ${tone}`}>
        <MetricIcon type={icon} />
      </div>

      <div className="metric-content">
        <div className="metric-label">{label}</div>
        <div className="metric-value">{value}</div>
        <div className="metric-meta">{meta}</div>
      </div>
    </div>
  );
}

// Display the user recent monthly spending as a line chart.
function TrendChart({rows}) {
  // Show an empty state when no spending history is available.
  if (!rows || rows.length === 0) {
    return <div className="empty-state compact">No spending history yet.</div>;
  }

  // Collect the spending totals used to determine the chart scale.
  const values = rows.map(function (row) {
    return Number(row.total || 0);
  });

  let maxValue = Math.max.apply(null, values);

  // Prevent division by zero when all values are zero.
  if (maxValue <= 0) {
    maxValue = 1;
  }

  // Define the chart dimensions and spacing.
  const width = 640;
  const height = 220;
  const left = 18;
  const right = 18;
  const top = 18;
  const bottom = 34;
  const chartWidth = width - left - right;
  const chartHeight = height - top - bottom;
  const divisor = Math.max(rows.length - 1, 1);

  const points = rows.map(function (row, index) {
    const x = left + (index / divisor) * chartWidth;
    const y = top + chartHeight - (Number(row.total || 0) / maxValue) * chartHeight;

    return {x, y, row};
  });

  // Build the SVG point strings for the trend line and shaded area.
  const linePoints = points.map(function (point) {
    return `${point.x},${point.y}`;
  }).join(' ');

  const areaPoints = `${left},${top + chartHeight} ${linePoints} ${left + chartWidth},${top + chartHeight}`;

  return (
    <div className="trend-chart-wrap">
      <svg className="trend-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Six month spending trend">
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5b7cfa" stopOpacity="0.24" />
            <stop offset="100%" stopColor="#5b7cfa" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Draw horizontal chart guide lines. */}
        {[0.25, 0.5, 0.75, 1].map(function (fraction) {
          const y = top + chartHeight - chartHeight * fraction;

          return <line key={fraction} x1={left} x2={left + chartWidth} y1={y} y2={y} className="chart-grid-line" />;
        })}

        {/* Draw the shaded area beneath the spending line. */}
        <polygon points={areaPoints} fill="url(#trendFill)" />

        {/* Draw the main spending trend line. */}
        <polyline points={linePoints} className="trend-line" />

        {/* Draw a marker for each month in the trend. */}
        {points.map(function (point) {
          return <circle key={point.row.month} cx={point.x} cy={point.y} r="4.5" className="trend-point" />;
        })}

        {/* Display the abbreviated month beneath each data point. */}
        {points.map(function (point) {
          return <text key={`${point.row.month}-label`} x={point.x} y={height - 8} textAnchor="middle" className="chart-label">{shortMonth(point.row.month)}</text>;
        })}
      </svg>
    </div>
  );
}

// Display the selected month spending by category.
function CategoryBreakdown({rows}) {
  if (!rows || rows.length === 0) {
    return <div className="empty-state compact">No category spending for this month.</div>;
  }

  // Calculate total spending across all categories.
  const total = rows.reduce(function (sum, row) {
    return sum + Number(row.total || 0);
  }, 0);

  let running = 0;

  // Store each category's section of the donut chart.
  const stops = [];

  // Build the color ranges used by the donut chart.
  rows.forEach(function (row, index) {
    let percent = 0;

    if (total > 0) {
      percent = (Number(row.total || 0) / total) * 100;
    }

    const start = running;
    running += percent;

    const color = CATEGORY_COLORS[index % CATEGORY_COLORS.length];

    stops.push(`${color} ${start.toFixed(2)}% ${running.toFixed(2)}%`);
  });

  // Render the spending donut chart and category legend.
  return (
    <div className="category-breakdown">
      <div className="donut-wrap">
        <div className="donut" style={{background: `conic-gradient(${stops.join(', ')})`}}>
          <div className="donut-center">
            <span className="donut-label">Spent</span>
            <strong>{money(total)}</strong>
          </div>
        </div>
      </div>

      <div className="category-legend">
        {rows.slice(0, 6).map(function (row, index) {
          let percent = 0;

          if (total > 0) {
            percent = (Number(row.total || 0) / total) * 100;
          }

          return (
            <div className="legend-row" key={row.category}>
              <span className="legend-dot" style={{background: CATEGORY_COLORS[index % CATEGORY_COLORS.length]}} />
              <span className="legend-name">{row.category}</span>
              <span className="legend-percent">{percent.toFixed(0)}%</span>
              <strong>{money(row.total)}</strong>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Load the Plaid Link script and report when it is ready.
function usePlaidLinkScript() {
  const [loaded, setLoaded] = useState(false);

  // Load Plaid Link once when the component is mounted.
  useEffect(function () {
    if (window.Plaid) {
      setLoaded(true);
      return;
    }

    const existing = document.querySelector('script[data-plaid-link="true"]');
    if (existing) {
      existing.addEventListener('load', function () {
        setLoaded(true);
      });
      return;
    }

    // Create and append the Plaid Link script.
    const script = document.createElement('script');
    script.src = 'https://cdn.plaid.com/link/v2/stable/link-initialize.js';
    script.async = true;
    script.dataset.plaidLink = 'true';

    script.onload = function () {
      setLoaded(true);
    };

    script.onerror = function () {
      setLoaded(false);
    };

    document.body.appendChild(script);
  }, []);

  return loaded;
}

// Display the users main budgeting dashboard.
export default function DashboardPage() {
  const {month, setMonth} = useActivityMonth();
  const [usage, setUsage] = useState([]);
  const [cats, setCats] = useState([]);
  const [totals, setTotals] = useState([]);
  const [plaid, setPlaid] = useState(null);
  const [linkToken, setLinkToken] = useState(null);
  const [plaidBusy, setPlaidBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  const plaidScriptLoaded = usePlaidLinkScript();
  const plaidHandlerRef = useRef(null);

  // Load all dashboard information from the backend.
  async function load() {
    setLoading(true);
    setErr(null);

    try {
      // Load the dashboard data in parallel.
      const [u, c, t, p] = await Promise.all([
        api.budgetUsage(month).catch(function () {
          return [];
        }),
        api.categorySpending(month).catch(function () {
          return [];
        }),
        api.monthlyTotals().catch(function () {
          return [];
        }),
        api.plaidStatus().catch(function () {
          return null;
        }),
      ]);

      // Store the returned dashboard data.
      setUsage(u);
      setCats(c);
      setTotals(t);
      setPlaid(p);

      // Request a Link token when Plaid is available and configured.
      if (p && p.enabled && p.configured) {
        try {
          const tokenResponse = await api.plaidLinkToken();
          setLinkToken(tokenResponse.link_token);
        } catch {
          setLinkToken(null);
        }
      } else {
        setLinkToken(null);
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(function () {
    load();
  }, [month]);

  useEffect(function () {
    function onPlaidUpdated() {
      load();
    }
    window.addEventListener('plaid:updated', onPlaidUpdated);

    return function () {
      window.removeEventListener('plaid:updated', onPlaidUpdated);
    };
  }, [month]);

  // Configure Plaid Link when both the script and Link token are available.
  useEffect(function () {
    if (!plaidScriptLoaded || !linkToken || !window.Plaid) {
      return;
    }

    // Create the Plaid Link handler.
    plaidHandlerRef.current = window.Plaid.create({
      token: linkToken,

      // Exchange the token and sync transactions after a successful connection.
      onSuccess: async function (publicToken, metadata) {
        try {
          setPlaidBusy(true);

          let institution = null;

          if (metadata && metadata.institution) {
            institution = metadata.institution.name;
          }

          await api.plaidExchange(publicToken, institution);
          await api.plaidSync();
          await load();

          // Notify the rest of the application that Plaid data changed.
          window.dispatchEvent(new Event('plaid:updated'));
        } catch (e) {
          setErr(e.message);
        } finally {
          setPlaidBusy(false);
        }
      },

      onExit: function (e) {
        if (e) {
          setErr(e.display_message || e.error_message || 'Plaid Link exited with an error');
        }
      },
    });
  }, [plaidScriptLoaded, linkToken]);

  // Synchronize the user latest Plaid transactions.
  async function syncPlaid() {
    try {
      setPlaidBusy(true);

      await api.plaidSync();
      await load();
    } catch (e) {
      setErr(e.message);
    } finally {
      setPlaidBusy(false);
    }
  }

  // Calculate the user total budget for the selected month.
  const totalBudget = useMemo(function () {
    return usage.reduce(function (sum, row) {
      return sum + Number(row.budget || 0);
    }, 0);
  }, [usage]);

  // Calculate total spending across the user active budgets.
  const totalSpent = useMemo(function () {
    return usage.reduce(function (sum, row) {
      return sum + Number(row.spent || 0);
    }, 0);
  }, [usage]);

  // Calculate the amount of budget still available.
  const remaining = totalBudget - totalSpent;

  // Calculate total budget utilization.
  let budgetPercent = 0;

  if (totalBudget > 0) {
    budgetPercent = (totalSpent / totalBudget) * 100;
  }

  // Store recent totals used to compare spending against the previous month.
  let previousMonthTotal = 0;
  let currentTrendTotal = 0;

  // Retrieve the most recent monthly spending total.
  if (totals.length > 0) {
    currentTrendTotal = Number(totals[totals.length - 1].total || 0);
  }

  // Retrieve the previous month spending total when available.
  if (totals.length > 1) {
    previousMonthTotal = Number(totals[totals.length - 2].total || 0);
  }

  // Build the spending comparison message.
  let trendText = 'First month of tracked activity';

  if (previousMonthTotal > 0) {
    const change = ((currentTrendTotal - previousMonthTotal) / previousMonthTotal) * 100;

    let direction = 'lower';

    if (change >= 0) {
      direction = 'higher';
    }

    trendText = `${Math.abs(change).toFixed(1)}% ${direction} than last month`;
  }

  // Determine whether Plaid Link can currently be opened.
  const canOpenLink = Boolean(plaidScriptLoaded && linkToken && plaidHandlerRef.current && !plaidBusy);

  // Set the default bank connection status.
  let plaidConnectionTitle = 'Bank connection unavailable';
  let plaidConnectionSubtitle = 'Unavailable';

  // Update the connection status when Plaid is enabled.
  if (plaid && plaid.enabled) {
    plaidConnectionSubtitle = 'Test mode';

    if (plaid.configured) {
      plaidConnectionTitle = 'Connect a bank';
    }

    if (plaid.linked) {
      plaidConnectionTitle = 'Bank connected';
    }
  }

  // Build the Plaid connection or synchronization button.
  let plaidButton = null;

  if (plaid && plaid.enabled && plaid.configured) {
    // Show the sync button when a bank is already connected.
    if (plaid.linked) {
      let syncButtonLabel = 'Sync transactions';

      if (plaidBusy) {
        syncButtonLabel = 'Syncing…';
      }

      plaidButton = (
        <button className="button secondary" disabled={plaidBusy} onClick={syncPlaid}>
          {syncButtonLabel}
        </button>
      );
    } else {
      // Show the connection button when no bank is currently connected.
      let label = 'Connect bank';

      if (!plaidScriptLoaded) {
        label = 'Loading Plaid…';
      }

      if (plaidBusy) {
        label = 'Connecting…';
      }

      plaidButton = (
        <button
          className="button primary"
          disabled={!canOpenLink}
          onClick={function () {
            if (plaidHandlerRef.current && plaidHandlerRef.current.open) {
              plaidHandlerRef.current.open();
            }
          }}
        >
          {label}
        </button>
      );
    }
  }

  // Set the budget utilization summary shown beneath the metric.
  let budgetUtilizationMeta = 'Approaching monthly limit';
  if (budgetPercent <= 80) {
    budgetUtilizationMeta = 'Spending is within plan';
  }

  // Set the bank connection indicator style.
  let connectionDotClass = 'connection-dot';

  if (plaid && plaid.linked) {
    connectionDotClass += ' connected';
  }
  let errorContent = null;

  if (err) {
    errorContent = <div className="alert error">{err}</div>;
  }

  // Build an empty state when no budgets exist for the selected month.
  let budgetEmptyState = null;

  if (usage.length === 0) {
    budgetEmptyState = <div className="empty-state">No budgets for {monthLabel(month)}. Add one from the Budgets page.</div>;
  }

  // Display a bank availability message when Plaid is enabled but not configured.
  let unavailableBankMessage = null;
  if (plaid && plaid.enabled && !plaid.configured) {
    unavailableBankMessage = <div className="sandbox-disclaimer">Bank linking is temporarily unavailable.</div>;
  }

  // Display the Sandbox notice before the user connects a bank.
  let testModeMessage = null;
  if (plaid && plaid.configured && !plaid.linked) {
    testModeMessage = <div className="sandbox-disclaimer">Bank connections are currently available in test mode.</div>;
  }

  // Show a loading state while dashboard information is being retrieved.
  let mainContent = (
    <div className="loading-card">
      <div className="loading-mark" />
      <span>Preparing your financial overview…</span>
    </div>
  );

  // Build the dashboard after all initial data has loaded.
  if (!loading) {
    mainContent = (
      <>
        <section className="metric-grid">
          <StatCard label="Monthly budget" value={money(totalBudget)} meta={`${usage.length} active categories`} icon="wallet" tone="blue" />
          <StatCard label="Spent this month" value={money(totalSpent)} meta={trendText} icon="spend" tone="purple" />
          <StatCard label="Available to spend" value={money(remaining)} meta={`${Math.max(0, 100 - budgetPercent).toFixed(0)}% of budget remaining`} icon="remaining" tone="green" />
          <StatCard label="Budget utilization" value={`${budgetPercent.toFixed(0)}%`} meta={budgetUtilizationMeta} icon="chart" tone="orange" />
        </section>

        <section className="dashboard-grid primary-grid">
          <div className="surface chart-surface">
            <div className="section-heading">
              <div>
                <span className="section-kicker">SPENDING TREND</span>
                <h2>Monthly activity</h2>
              </div>

              <span className="status-badge neutral">Last 6 months</span>
            </div>

            <TrendChart rows={totals} />
          </div>

          <div className="surface">
            <div className="section-heading">
              <div>
                <span className="section-kicker">BREAKDOWN</span>
                <h2>Spending by category</h2>
              </div>

              <span className="section-period">{monthLabel(month)}</span>
            </div>

            <CategoryBreakdown rows={cats} />
          </div>
        </section>

        <section className="dashboard-grid secondary-grid">
          <div className="surface">
            <div className="section-heading">
              <div>
                <span className="section-kicker">BUDGET HEALTH</span>
                <h2>Category limits</h2>
              </div>

              <span className="status-badge neutral">{usage.length} categories</span>
            </div>

            <div className="budget-health-list">
              {budgetEmptyState}

              {usage.map(function (item) {
                const percent = Math.round(Number(item.usagePct || 0) * 100);
                let state = 'healthy';
                // Warn when the user has used at least 80 percent of the category budget.
                if (percent >= 80) {
                  state = 'warning';
                }
                // Mark the category as over budget at 100 percent.
                if (percent >= 100) {
                  state = 'danger';
                }

                return (
                  <div className="budget-health-row" key={item.budget_id}>
                    <div className="budget-health-topline">
                      <div>
                        <strong>{item.category}</strong>
                        <span>{money(item.spent)} of {money(item.budget)}</span>
                      </div>

                      <span className={`usage-value ${state}`}>{percent}%</span>
                    </div>

                    <div className="progress-track">
                      <div className={`progress-fill ${state}`} style={{width: `${Math.min(percent, 100)}%`}} />
                    </div>

                    <div className="budget-remaining">{money(item.remaining)} remaining</div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="surface plaid-surface">
            <div className="plaid-brand-row">
              <div className="bank-icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="m3 10 9-6 9 6"/>
                  <path d="M5 10v8"/>
                  <path d="M9.5 10v8"/>
                  <path d="M14.5 10v8"/>
                  <path d="M19 10v8"/>
                  <path d="M3 20h18"/>
                </svg>
              </div>

              <div>
                <span className="section-kicker">BANKING</span>
                <h2>Bank connection</h2>
              </div>
            </div>

            <div className="connection-status">
              <span className={connectionDotClass} />

              <div>
                <strong>{plaidConnectionTitle}</strong>
                <span>{plaidConnectionSubtitle}</span>
              </div>
            </div>

            <p className="surface-copy">Link an account to keep your transactions up to date automatically.</p>

            {unavailableBankMessage}
            {plaidButton}
            {testModeMessage}
          </div>
        </section>
      </>
    );
  }

  // Render the dashboard page.
  return (
    <div className="page-stack">
      <header className="page-header">
        <div>
          <span className="eyebrow">FINANCIAL OVERVIEW</span>
          <h1>Dashboard</h1>
          <p>Track your monthly spending and stay ahead of your budget.</p>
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
      {mainContent}
    </div>
  );
}